/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { patchLeaflet } from '../utils/leafletPatch';
patchLeaflet();

import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import L from 'leaflet';

patchLeaflet();

import { motion, AnimatePresence } from 'motion/react';
import { cleanSideNumber } from '../utils/coWyjechaloTracker';
import { getOstravaVehicleSpecs } from "../data/ostravaTransitData";
import { LINES, Vehicle, TransitStop, getVehicleSpecs, formatVehicleBrandModel, getLinesForStop, shouldDisplayStopCode, formatLineName, normalizeLineId, compareLineId, VehicleInfoEmojis, DEFAULT_VEHICLE_INFO_EMOJIS, VEHICLE_SPECS_DATABASE, isSeasonalLine, getLineTypeTag } from '../data/transitData';
import { shapeDebug } from '../utils/shapeDebug';
import { syncLiveVehiclesToHistory, getLocalHistoryCache, VehicleLastSeen } from '../data/vehicleHistoryStore';
import { getStopObject, getStopName } from '../utils/stopUtils';
import { Bus, Landmark, Check, Navigation, MapPin, SlidersHorizontal, Info, RefreshCw, Menu, Search, Star, X, Compass, MoreVertical, Ticket, Train, Crosshair, Share2, ArrowLeft, ArrowRight, ArrowUpRight, ArrowDown, ArrowUp, Accessibility, Snowflake, Calendar, Layers, AlertTriangle, Play, Square, ChevronLeft, ChevronRight, ChevronDown, ShieldAlert, TrendingUp, Clock, BellRing, Locate, LocateFixed, LocateOff, Eye, EyeOff, Sparkles, ShieldCheck, Activity, CheckCircle2, XCircle, Zap, Droplet, Droplets, ZoomIn, ZoomOut, RotateCcw, Maximize2, ExternalLink, Camera, Code } from 'lucide-react';
import { ref, onValue, get, set as dbSet } from 'firebase/database';
import { rtdb, customRtdb } from '../firebase';
import FavoritesDashboard from './FavoritesDashboard';
import { renderEmojiOrSvg } from './EmojiRenderer';
import { CustomMainButtonConfig, isScheduleActive, expandTrackedItemsToSides } from '../types/mainButton';
type CustomDummyStop = any;
type CustomDummyRoute = any;
const calculateDummyVehicles = (..._args: any[]): any[] => [];
const calculatePolylineDistanceMeters = (..._args: any[]): number => 0;
const formatDistanceText = (..._args: any[]): string => '';
const computeRouteTripSchedule = (..._args: any[]): any[] => [];
const timeToSeconds = (..._args: any[]): number => 0;
const detectTripDirection = (..._args: any[]): number => 0;
const formatSecToHHMM = (..._args: any[]): string => '';
const groupDeparturesIntoTrips = (..._args: any[]): any[] => [];
const generateDynamicDeparturesForStop = (..._args: any[]): any[] => [];
import { SvgPathRenderer } from './SvgPathRenderer';
import { ApiDiagnosticsModal, ApiDiagnosticsData } from './ApiDiagnosticsModal';

interface FavGroup {
  id: string;
  name: string;
  stops: string[];
  lines: string[];
  vehicles: string[];
}

function getLineDirectionAtStop(stopLat: number, stopLng: number, path: [number, number][]) {
  if (!path || path.length < 2) return null;
  let closestIdx = 0;
  let minDistance = Infinity;
  for (let i = 0; i < path.length; i++) {
    const dx = path[i][1] - stopLng;
    const dy = path[i][0] - stopLat;
    const dist = dx * dx + dy * dy;
    if (dist < minDistance) {
      minDistance = dist;
      closestIdx = i;
    }
  }
  let dx = 0;
  let dy = 0;
  if (closestIdx < path.length - 1) {
    dx = path[closestIdx + 1][1] - path[closestIdx][1];
    dy = path[closestIdx + 1][0] - path[closestIdx][0];
  } else if (closestIdx > 0) {
    dx = path[closestIdx][1] - path[closestIdx - 1][1];
    dy = path[closestIdx][0] - path[closestIdx - 1][0];
  }
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len > 0) {
    return { dx: dx / len, dy: dy / len };
  }
  return null;
}

const GLOBAL_REAL_SHAPES_CACHE: Record<string, [number, number][]> = {};
const GLOBAL_PRAGUE_COURSE_CACHE = new Map<string, any>();

function isTechnicalTripId(tripId: string | null | undefined): boolean {
  if (!tripId) return false;
  const lower = tripId.toLowerCase();
  return lower.includes('zjazd') || 
         lower.includes('dojazd') || 
         lower.includes('tech') || 
         lower.includes('depot') ||
         lower.includes('sluzb') ||
         /(_|-|\d)[zdt](_|-|\d|$)/.test(lower);
}
export function getStopTransportTypes(stop: { id: string; name?: string; type?: string; companyId?: number; zoneId?: string; cityName?: string }, customStops?: any) {
  if (!stop) return { isTramType: false, isBusType: false, isTrainType: false };

  const sType = String(stop.type || '').toLowerCase().trim();
  const isExplicitBus = sType === 'bus' || sType === 'autobus';
  const isExplicitTram = sType === 'tram' || sType === 'tramwaj';
  const isExplicitTrain = sType === 'train' || sType === 'rail' || sType === 'metro' || sType === 'kolej';
  const isExplicitBusTram = sType === 'bus_tram' || sType === 'tram_bus' || sType === 'bus-tram' || sType === 'tram-bus';

  if (isExplicitBusTram) {
    return { isTramType: true, isBusType: true, isTrainType: false };
  }

  const directLines = Object.keys(LINES).map(lId => LINES[lId]).filter(l => {
    if (!l) return false;
    if (l.stops && l.stops.includes(stop.id)) return true;
    if (l.tripStops) {
      for (const ts of Object.values(l.tripStops)) {
        if (ts && ts.includes(stop.id)) return true;
      }
    }
    return false;
  });

  const hasDirectTram = directLines.some(l => l.type === 'tram');
  const hasDirectBus = directLines.some(l => l.type === 'bus');
  const hasDirectTrain = directLines.some(l => l.type === 'train' || l.type === 'metro');

  if (directLines.length > 0 || isExplicitBus || isExplicitTram || isExplicitTrain) {
    const isTramType = isExplicitTram || hasDirectTram;
    const isBusType = isExplicitBus || hasDirectBus;
    const isTrainType = (isExplicitTrain || hasDirectTrain) && !isTramType && !isBusType;
    return { isTramType, isBusType: isBusType || (!isTramType && !isTrainType), isTrainType };
  }

  const linesForStop = getLinesForStop(stop.id, stop.name).map(lId => LINES[lId]).filter(Boolean);
  const hasTram = linesForStop.some(l => l.type === 'tram');
  const hasBus = linesForStop.some(l => l.type === 'bus');
  const hasTrain = linesForStop.some(l => l.type === 'train' || l.type === 'metro');

  const isTramType = hasTram;
  const isBusType = hasBus || (!hasTram && !hasTrain);
  const isTrainType = hasTrain && !isTramType && !isBusType;

  return { isTramType, isBusType, isTrainType };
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

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? '100%' : '-100%',
    opacity: 0
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: { type: 'tween' as const, ease: 'easeInOut' as const, duration: 0.25 }
  },
  exit: (direction: number) => ({
    x: direction < 0 ? '100%' : '-100%',
    opacity: 0,
    transition: { type: 'tween' as const, ease: 'easeInOut' as const, duration: 0.25 }
  })
};

function isSameTerminal(dirStr: string, stopStr: string): boolean {
  if (!dirStr || !stopStr) return false;

  const norm = (str: string) => {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/pętla|petla|dworzec|stacja|lotnisko|port|baza|zajezd|nádraží|nadrazi|stazione|bahnhof/g, '')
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

export function getLocalTime(): Date {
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
}

export function getLocalDateStr(dateInput?: Date): string {
  const d = dateInput || getLocalTime();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentDayType(): 'weekday' | 'saturday' | 'sunday' {
  const day = getLocalTime().getDay(); // 0 is Sunday, 6 is Saturday
  if (day === 0) return 'sunday';
  if (day === 6) return 'saturday';
  return 'weekday';
}

export function getTimetableDateForSubTab(subTab: 'weekday' | 'saturday' | 'sunday'): string {
  const base = getLocalTime();
  const todayType = getCurrentDayType();
  if (subTab === todayType) {
    return getLocalDateStr();
  }
  
  // Find the next upcoming date matching the day type within the active week
  for (let i = 1; i <= 7; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    const day = d.getDay();
    const dType = day === 0 ? 'sunday' : (day === 6 ? 'saturday' : 'weekday');
    if (dType === subTab) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayStr = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${dayStr}`;
    }
  }
  return getLocalDateStr();
}

export function getNext7Days(): Array<{
  dateStr: string;
  label: string;
  dayOfWeek: number;
  dayNamePl: string;
  dayNamePlShort: string;
  dayNum: string;
  monthNum: string;
  isToday: boolean;
  isTomorrow: boolean;
  dayType: 'weekday' | 'saturday' | 'sunday';
}> {
  const days: Array<{
    dateStr: string;
    label: string;
    dayOfWeek: number;
    dayNamePl: string;
    dayNamePlShort: string;
    dayNum: string;
    monthNum: string;
    isToday: boolean;
    isTomorrow: boolean;
    dayType: 'weekday' | 'saturday' | 'sunday';
  }> = [];
  const base = getLocalTime();
  const dayNamesPl = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  const dayNamesPlShort = ['Nd', 'Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob'];

  for (let i = 0; i < 7; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${dayStr}`;
    const dayOfWeek = d.getDay();
    const dayType: 'weekday' | 'saturday' | 'sunday' = dayOfWeek === 0 ? 'sunday' : (dayOfWeek === 6 ? 'saturday' : 'weekday');
    const label = i === 0 ? 'Dzisiaj' : (i === 1 ? 'Jutro' : `${dayNamesPlShort[dayOfWeek]} ${dayStr}.${m}`);
    
    days.push({
      dateStr,
      label,
      dayOfWeek,
      dayNamePl: dayNamesPl[dayOfWeek],
      dayNamePlShort: dayNamesPlShort[dayOfWeek],
      dayNum: dayStr,
      monthNum: m,
      isToday: i === 0,
      isTomorrow: i === 1,
      dayType
    });
  }
  return days;
}

const STOP_ID_MAP: Record<string, string> = {};

export function resolveCleanStopId(stopOrId: any): string {
  if (!stopOrId) return '';
  const raw = typeof stopOrId === 'object' ? String(stopOrId.id || stopOrId.stopId || '') : String(stopOrId);
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return STOP_ID_MAP[trimmed] || trimmed;
}

export function getEasterDate(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

export function isHoliday(date: Date): boolean {
  const y = date.getFullYear();
  const m = date.getMonth() + 1; // 1-12
  const d = date.getDate();

  // Fixed holidays
  if (m === 1 && d === 1) return true; // Nowy Rok
  if (m === 1 && d === 6) return true; // Trzech Króli
  if (m === 5 && d === 1) return true; // Święto Pracy
  if (m === 8 && d === 15) return true; // Wniebowzięcie NMP
  if (m === 11 && d === 1) return true; // Wszystkich Świętych
  if (m === 12 && d === 25) return true; // Boże Narodzenie 1
  if (m === 12 && d === 26) return true; // Boże Narodzenie 2

  // Easter-based moving holidays
  const easter = getEasterDate(y);
  
  // Easter Monday (+1 day from Easter)
  const easterMonday = new Date(easter);
  easterMonday.setUTCDate(easterMonday.getUTCDate() + 1);
  if (m === (easterMonday.getUTCMonth() + 1) && d === easterMonday.getUTCDate()) return true;

  // Boże Ciało (+60 days from Easter)
  const bozeCialo = new Date(easter);
  bozeCialo.setUTCDate(bozeCialo.getUTCDate() + 60);
  if (m === (bozeCialo.getUTCMonth() + 1) && d === bozeCialo.getUTCDate()) return true;

  return false;
}

export function isSatSunOrHoliday(date: Date): boolean {
  const day = date.getDay(); // 0 is Sunday, 6 is Saturday
  if (day === 0 || day === 6) return true;
  return isHoliday(date);
}

export function isWeekday(date: Date): boolean {
  const day = date.getDay(); // 0 is Sunday, 6 is Saturday
  return day >= 1 && day <= 5; // Monday to Friday
}

export function parseLocalDate(dateStr: string): Date {
  if (!dateStr) return new Date();
  
  try {
    // If it contains timezone information (e.g. Z or +02:00), JavaScript Date handles it directly
    const hasTimezone = dateStr.includes('Z') || /\+\d{2}/.test(dateStr) || /-\d{2}/.test(dateStr);
    let depDate: Date;

    if (hasTimezone) {
      return new Date(dateStr);
    } else {
      const cleaned = dateStr.replace(' ', 'T');
      if (!cleaned.includes('T')) {
        const timeParts = cleaned.split(':').map(Number);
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
    return new Date(dateStr);
  }
}

export function getLocalTimeString(date: Date | string | number): string {
  const d = typeof date === 'string' ? parseLocalDate(date) : (typeof date === 'number' ? new Date(date) : date);
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Prague',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false
    });
    const parts = formatter.formatToParts(d);
    const hour = parts.find(p => p.type === 'hour')?.value || '00';
    const minute = parts.find(p => p.type === 'minute')?.value || '00';
    return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  } catch (e) {
    const fallbackD = new Date(d);
    return `${String(fallbackD.getHours()).padStart(2, '0')}:${String(fallbackD.getMinutes()).padStart(2, '0')}`;
  }
}

export function findMatchingCourse(schedule: any[], dep: any, selectedStop: any): any {
  if (!schedule || schedule.length === 0) return null;
  if (!dep) return schedule[0];

  const parseToMin = (timeStr: string) => {
    if (!timeStr) return -1;
    const clean = String(timeStr).trim().substring(0, 5);
    const parts = clean.split(':').map(Number);
    if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return -1;
    return parts[0] * 60 + parts[1];
  };

  const normalizeStopId = (id: any) => {
    if (!id) return '';
    let str = String(id).trim().toLowerCase();
    str = str.replace(/_(all|exact|sister|dummy)$/g, '');
    str = str.replace(/^0+/, '');
    return str;
  };

  const normalizeText = (text: any) => {
    if (!text) return '';
    return String(text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s*\(\d+\)$/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const getHeadsignMatchScore = (dir1: string, dir2: string) => {
    const n1 = normalizeText(dir1);
    const n2 = normalizeText(dir2);
    if (!n1 || !n2) return 0;
    if (n1 === n2) return 100;
    if (n1.includes(n2) || n2.includes(n1)) return 80;

    const w1 = n1.split(' ').filter(w => w.length > 2);
    const w2 = n2.split(' ').filter(w => w.length > 2);
    const common = w1.filter(w => w2.includes(w));
    if (common.length > 0) return 40 + common.length * 10;

    return -100; // Strong penalty if directions clearly conflict
  };

  const depTripId = String(dep.tripId || '').trim().toLowerCase();
  const depScheduledTime = dep.scheduledTime || dep.departureTime || dep.time || dep.estimatedTime || '';
  const depMin = parseToMin(depScheduledTime);
  const depDirection = dep.direction || dep.headsign || dep.stopHeadsign || dep.destination || '';

  const cleanSelStopId = normalizeStopId(selectedStop?.id || dep.stopId);
  const selStopName = normalizeText(selectedStop?.name || dep.stopName);

  // 1. Exact or high-confidence tripId match
  if (depTripId) {
    const exactMatch = schedule.find((c: any) => String(c.tripId || '').trim().toLowerCase() === depTripId);
    if (exactMatch) return exactMatch;

    const substringMatch = schedule.find((c: any) => {
      const cTripId = String(c.tripId || '').trim().toLowerCase();
      if (!cTripId) return false;
      if (cTripId === depTripId) return true;
      if (depTripId.length >= 3 && cTripId.length >= 3) {
        if (cTripId.includes(depTripId) || depTripId.includes(cTripId)) return true;
        const depParts = depTripId.split(/[-_]/).filter(p => p.length >= 2);
        const cParts = cTripId.split(/[-_]/).filter(p => p.length >= 2);
        return depParts.some(dp => cParts.includes(dp));
      }
      return false;
    });
    if (substringMatch) return substringMatch;
  }

  // 2. Score every course in schedule to find the BEST match
  let bestCourse = null;
  let maxScore = -Infinity;

  schedule.forEach((c: any) => {
    let courseScore = 0;

    const courseHeadsign = c.headsign || c.endStop || c.direction || (c.stops && c.stops.length > 0 ? c.stops[c.stops.length - 1].name : '');
    const headsignScore = getHeadsignMatchScore(depDirection, courseHeadsign);
    courseScore += headsignScore;

    const cStartMin = parseToMin(c.startTime);
    const cEndMin = parseToMin(c.endTime);

    let bestStopMatchScore = -Infinity;

    if (Array.isArray(c.stops) && c.stops.length > 0) {
      c.stops.forEach((stop: any) => {
        const sId = normalizeStopId(stop.id || stop.stopId);
        const sName = normalizeText(stop.name || stop.stopName);
        const stopTimeStr = stop.departureTime || stop.arrivalTime || stop.time || '';
        const stopMin = parseToMin(stopTimeStr);

        let stopMatchBonus = 0;
        if (cleanSelStopId && sId) {
          if (cleanSelStopId === sId) {
            stopMatchBonus = 120;
          } else if (cleanSelStopId.includes(sId) || sId.includes(cleanSelStopId)) {
            stopMatchBonus = 80;
          }
        }
        if (stopMatchBonus === 0 && selStopName && sName) {
          if (selStopName === sName) {
            stopMatchBonus = 90;
          } else if (selStopName.includes(sName) || sName.includes(selStopName)) {
            stopMatchBonus = 70;
          } else {
            const w1 = selStopName.split(' ').filter(w => w.length > 2);
            const w2 = sName.split(' ').filter(w => w.length > 2);
            if (w1.some(w => w2.includes(w))) {
              stopMatchBonus = 50;
            }
          }
        }

        // Time difference at this stop vs depMin
        if (depMin >= 0 && stopMin >= 0) {
          const diff = Math.abs(stopMin - depMin);
          if (diff <= 15) {
            const timeScore = Math.max(0, 150 - diff * 15); // exact minute match = +150
            const totalStopScore = stopMatchBonus + timeScore;
            if (totalStopScore > bestStopMatchScore) {
              bestStopMatchScore = totalStopScore;
            }
          }
        }
      });
    }

    if (bestStopMatchScore > -Infinity) {
      courseScore += bestStopMatchScore;
    } else if (depMin >= 0 && cStartMin >= 0) {
      // No stop specifically matched, check course startTime or time window
      const startDiff = Math.abs(cStartMin - depMin);
      if (startDiff <= 10) {
        courseScore += (100 - startDiff * 10);
      } else if (cEndMin >= cStartMin && depMin >= cStartMin && depMin <= cEndMin) {
        courseScore += 30; // Within travel time window
      }
    }

    if (courseScore > maxScore) {
      maxScore = courseScore;
      bestCourse = c;
    }
  });

  if (bestCourse && maxScore > 0) {
    return bestCourse;
  }

  // 3. Fallback: find course with closest stop departure time and matching direction
  if (depMin >= 0) {
    let closestCourse = null;
    let minDiff = Infinity;
    schedule.forEach((c: any) => {
      const cHead = c.headsign || c.endStop || c.direction || '';
      const hScore = getHeadsignMatchScore(depDirection, cHead);
      if (hScore < -50) return; // ignore opposite direction in fallback if possible

      (c.stops || []).forEach((s: any) => {
        const sMin = parseToMin(s.departureTime || s.arrivalTime);
        if (sMin >= 0) {
          const diff = Math.abs(sMin - depMin);
          if (diff < minDiff) {
            minDiff = diff;
            closestCourse = c;
          }
        }
      });
    });
    if (closestCourse) return closestCourse;
  }

  return schedule[0];
}

function isTechnicalCourse(course: any): boolean {
  if (!course) return false;
  if (isTechnicalTripId(course.tripId)) return true;
  
  const headsign = String(course.headsign || '').toLowerCase();
  const endStop = String(course.endStop || '').toLowerCase();
  const startStop = String(course.startStop || '').toLowerCase();
  const routeName = String(course.routeShortName || course.routeId || '').toLowerCase();

  // Polish keywords for depot/technical/out-of-service/garage trips
  const isDepot = headsign.includes('zajezdn') || headsign.includes('zaj.') ||
                  endStop.includes('zajezdn') || endStop.includes('zaj.') ||
                  startStop.includes('zajezdn') || startStop.includes('zaj.') ||
                  headsign.includes('wyjazd') || headsign.includes('zjazd') ||
                  headsign.includes('dojazd') || headsign.includes('techniczn') ||
                  headsign.includes('techniczy') || headsign.includes('sluzbowy') ||
                  headsign.includes('służbowy') || headsign.includes('przejazd techn') ||
                  endStop.includes('wyjazd') || endStop.includes('zjazd') ||
                  endStop.includes('techniczn') || endStop.includes('służbowy') ||
                  routeName.includes('zajezdn') || routeName.includes('zaj.');

  return isDepot;
}

export function getActiveCourseIndex(schedule: any[], selectedVehicle: any, currentMinutesNow: number): number {
  if (!schedule || schedule.length === 0) return -1;

  const delay = selectedVehicle?.delayMinutes || 0;

  // Helper to parse time string to minutes since midnight
  const parseToMin = (timeStr: string) => {
    if (!timeStr) return 0;
    const [h, m] = timeStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const vDir = selectedVehicle?.direction ? String(selectedVehicle.direction).toLowerCase().trim() : '';

  // 0. Primary priority: Try matching by tripId (flexible matching) first if vehicle has a valid tripId
  // Precise course identification from the operator API, preventing direction mismatches.
  if (selectedVehicle?.tripId) {
    const vTripId = String(selectedVehicle.tripId).trim();
    if (vTripId) {
      let bestMatchIdx = -1;
      let minDistanceForMatch = Infinity;
      let bestMatchTechnical = true;

      schedule.forEach((course, idx) => {
        const isTech = isTechnicalCourse(course);
        const cTripId = String(course.tripId).trim();
        let isIdMatch = cTripId === vTripId;

        if (!isIdMatch) {
          const parts = cTripId.split('_');
          if (parts.includes(vTripId)) isIdMatch = true;
          else if (parts.length > 0 && parts[parts.length - 1] === vTripId) isIdMatch = true;
          else if (cTripId.endsWith(`_${vTripId}`)) isIdMatch = true;
          else if (vTripId.length > 8) {
            const isDateOrShortId = /^\d{8}$/.test(vTripId) || /^\d{1,4}$/.test(vTripId);
            if (!isDateOrShortId && (cTripId.includes(vTripId) || vTripId.includes(cTripId))) {
              isIdMatch = true;
            }
          }
        }

        if (isIdMatch) {
          // Calculate time distance
          const startMin = parseToMin(course.startTime);
          let endMin = parseToMin(course.endTime);
          if (endMin < startMin) endMin += 24 * 60;

          let nowMin = currentMinutesNow;
          if (nowMin < 180) {
            if (startMin > 21 * 60) {
              nowMin += 24 * 60;
            }
          }

          const actualStart = startMin + delay;
          const actualEnd = endMin + delay;

          let distance = 0;
          if (nowMin < actualStart) {
            distance = actualStart - nowMin;
          } else if (nowMin > actualEnd) {
            distance = nowMin - actualEnd;
          } else {
            distance = 0; // Currently inside the course window
          }

          // Only accept the tripId match if it is within a reasonable 120-minute window
          if (distance <= 120) {
            const shouldReplace = bestMatchIdx === -1 ||
              (bestMatchTechnical && !isTech) ||
              (isTech === bestMatchTechnical && distance < minDistanceForMatch);

            if (shouldReplace) {
              minDistanceForMatch = distance;
              bestMatchIdx = idx;
              bestMatchTechnical = isTech;
            }
          }
        }
      });

      if (bestMatchIdx !== -1) {
        // If the vehicle has reached/passed the end of bestMatchIdx or time is past its scheduled end,
        // check if it should transition to the next course (return direction)
        const matchedCourse = schedule[bestMatchIdx];
        const endMin = parseToMin(matchedCourse.endTime) + delay;
        if (bestMatchIdx + 1 < schedule.length) {
          const nextCourse = schedule[bestMatchIdx + 1];
          const nextHead = String(nextCourse.headsign || '').toLowerCase().trim();
          const nextEnd = String(nextCourse.endStop || '').toLowerCase().trim();

          const matchesNextDir = vDir && (nextHead.includes(vDir) || vDir.includes(nextHead) || nextEnd.includes(vDir) || vDir.includes(nextEnd));

          if (matchesNextDir && currentMinutesNow >= endMin - 3) {
            return bestMatchIdx + 1;
          }
          const nextStartMin = parseToMin(nextCourse.startTime) + delay;
          if (currentMinutesNow >= endMin + 15 && currentMinutesNow >= nextStartMin - 5) {
            return bestMatchIdx + 1;
          }
        }

        return bestMatchIdx;
      }
    }
  }

  // 1. Secondary priority: Check if vehicle's direction explicitly matches a specific course headsign/endStop best (within +/- 45 mins window)
  if (vDir && vDir !== 'nieznany' && vDir !== 'unknown') {
    let exactDirMatchIdx = -1;
    let minTimeDiffForDir = Infinity;
    let bestIsDirMatchTechnical = true;
    let bestIsDirMatchCompleted = true;

    schedule.forEach((course, idx) => {
      const isTech = isTechnicalCourse(course);
      const cHead = String(course.headsign || '').toLowerCase().trim();
      const cEnd = String(course.endStop || '').toLowerCase().trim();
      
      const isMatch = (cHead && (cHead.includes(vDir) || vDir.includes(cHead))) ||
                      (cEnd && (cEnd.includes(vDir) || vDir.includes(cEnd)));

      if (isMatch) {
        const startMin = parseToMin(course.startTime);
        let endMin = parseToMin(course.endTime);
        if (endMin < startMin) endMin += 24 * 60;
        const actualStart = startMin + delay;
        const actualEnd = endMin + delay;

        let diff = 0;
        if (currentMinutesNow < actualStart) diff = actualStart - currentMinutesNow;
        else if (currentMinutesNow > actualEnd) diff = currentMinutesNow - actualEnd;
        else diff = 0;

        const isCompleted = currentMinutesNow >= actualEnd;

        const shouldReplace = exactDirMatchIdx === -1 ||
          (bestIsDirMatchCompleted && !isCompleted) ||
          (isCompleted === bestIsDirMatchCompleted && (
            (bestIsDirMatchTechnical && !isTech) ||
            (isTech === bestIsDirMatchTechnical && diff < minTimeDiffForDir)
          ));

        if (shouldReplace) {
          minTimeDiffForDir = diff;
          exactDirMatchIdx = idx;
          bestIsDirMatchTechnical = isTech;
          bestIsDirMatchCompleted = isCompleted;
        }
      }
    });

    if (exactDirMatchIdx !== -1 && minTimeDiffForDir <= 45) {
      return exactDirMatchIdx;
    }
  }

  // 2. Fallback: Distance-based time match (closest course taking delay into account)
  let bestIdx = -1;
  let bestScore = {
    distance: Infinity,
    isDirMatch: false,
    isTechnical: true,
    isCompleted: true,
    idx: -1
  };

  schedule.forEach((course, idx) => {
    const isTech = isTechnicalCourse(course);
    const startMin = parseToMin(course.startTime);
    let endMin = parseToMin(course.endTime);
    if (endMin < startMin) endMin += 24 * 60;

    let nowMin = currentMinutesNow;
    if (nowMin < 180) {
      if (startMin > 21 * 60) {
        nowMin += 24 * 60;
      }
    }

    const actualStart = startMin + delay;
    const actualEnd = endMin + delay;

    let distance = 0;
    if (nowMin < actualStart) {
      distance = actualStart - nowMin;
    } else if (nowMin > actualEnd) {
      distance = nowMin - actualEnd;
    } else {
      distance = 0; // Currently inside actual realization
    }

    const isCompleted = nowMin >= actualEnd;

    let isDirMatch = false;
    if (vDir && vDir !== 'nieznany' && vDir !== 'unknown') {
      const cHead = String(course.headsign || '').toLowerCase().trim();
      const cEnd = String(course.endStop || '').toLowerCase().trim();
      if (cHead.includes(vDir) || vDir.includes(cHead) || cEnd.includes(vDir) || vDir.includes(cEnd)) {
        isDirMatch = true;
      }
    }

    let isBetter = false;
    if (bestIdx === -1) {
      isBetter = true;
    } else {
      const currentBestDist = bestScore.distance;
      const currentBestDirMatch = bestScore.isDirMatch;
      const currentBestTechnical = bestScore.isTechnical;
      const currentBestCompleted = bestScore.isCompleted;

      // Prefer non-completed courses if we have a choice
      if (currentBestCompleted && !isCompleted) {
        isBetter = true;
      } else if (!currentBestCompleted && isCompleted) {
        isBetter = false;
      } else {
        if (currentBestTechnical && !isTech) {
          isBetter = true;
        } else if (!currentBestTechnical && isTech) {
          isBetter = false;
        } else {
          if (distance === 0 && currentBestDist === 0) {
            if (isDirMatch && !currentBestDirMatch) {
              isBetter = true;
            } else if (!isDirMatch && currentBestDirMatch) {
              isBetter = false;
            } else {
              isBetter = idx > bestIdx;
            }
          } else {
            if (isDirMatch && !currentBestDirMatch && distance <= 30) {
              isBetter = true;
            } else if (!isDirMatch && currentBestDirMatch && currentBestDist <= 30) {
              isBetter = false;
            } else {
              if (distance < currentBestDist) {
                isBetter = true;
              } else if (distance === currentBestDist) {
                if (isDirMatch && !currentBestDirMatch) {
                  isBetter = true;
                } else {
                  isBetter = idx > bestIdx;
                }
              }
            }
          }
        }
      }
    }

    if (isBetter) {
      bestIdx = idx;
      bestScore = {
        distance,
        isDirMatch,
        isTechnical: isTech,
        isCompleted,
        idx
      };
    }
  });

  return bestIdx !== -1 ? bestIdx : 0;
}

const renderGpsIndicator = (hasGps: boolean) => {
  if (hasGps) {
    return (
      <span className="flex items-center gap-0.5 text-emerald-400" title="Sygnał GPS aktywny (Dane na żywo)">
        <svg className="h-3 w-4" viewBox="0 0 16 12" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="8" width="3" height="4" rx="0.5" fill="currentColor" />
          <rect x="5" y="4" width="3" height="8" rx="0.5" fill="currentColor" />
          <rect x="10" y="0" width="3" height="12" rx="0.5" fill="currentColor" />
        </svg>
      </span>
    );
  } else {
    return (
      <span className="flex items-center gap-0.5 text-rose-500" title="Brak sygnału GPS (Dane rozkładowe)">
        <svg className="h-3 w-4" viewBox="0 0 16 12" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="8" width="3" height="4" rx="0.5" fill="currentColor" />
          <rect x="5" y="4" width="3" height="8" rx="0.5" fill="currentColor" />
          <rect x="10" y="0" width="3" height="12" rx="0.5" fill="currentColor" />
        </svg>
      </span>
    );
  }
};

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

function AutoMarqueeText({
  text,
  className = '',
  icon,
  style
}: {
  text: string;
  className?: string;
  icon?: React.ReactNode;
  style?: React.CSSProperties;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowWidth, setOverflowWidth] = useState<number>(0);

  useEffect(() => {
    const checkOverflow = () => {
      if (containerRef.current && textRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const textWidth = textRef.current.scrollWidth;
        if (textWidth > containerWidth + 2) {
          setOverflowWidth(textWidth - containerWidth + 16);
        } else {
          setOverflowWidth(0);
        }
      }
    };

    checkOverflow();
    window.addEventListener('resize', checkOverflow);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(() => checkOverflow());
      observer.observe(containerRef.current);
    }

    const t1 = setTimeout(checkOverflow, 100);
    const t2 = setTimeout(checkOverflow, 400);

    return () => {
      window.removeEventListener('resize', checkOverflow);
      if (observer) observer.disconnect();
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [text]);

  const moveDuration = Math.max(3, overflowWidth / 22);
  const totalDuration = moveDuration * 2 + 3; // 1.5s pause at start, 1.5s pause at end

  if (overflowWidth > 0) {
    return (
      <div ref={containerRef} className="overflow-hidden min-w-0 flex-1 relative flex items-center">
        <motion.div
          className={`whitespace-nowrap flex items-center gap-1.5 ${className}`}
          style={style}
          animate={{
            x: [0, 0, -overflowWidth, -overflowWidth, 0]
          }}
          transition={{
            duration: totalDuration,
            repeat: Infinity,
            repeatType: 'loop',
            times: [
              0,
              1.5 / totalDuration,
              (1.5 + moveDuration) / totalDuration,
              (3 + moveDuration) / totalDuration,
              1
            ],
            ease: 'easeInOut'
          }}
        >
          {icon}
          <span ref={textRef} className="whitespace-nowrap">{text}</span>
        </motion.div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="overflow-hidden min-w-0 flex-1 relative flex items-center">
      <div className={`whitespace-nowrap flex items-center gap-1.5 w-full ${className}`} style={style}>
        {icon}
        <span ref={textRef} className="whitespace-nowrap inline-block truncate">{text}</span>
      </div>
    </div>
  );
}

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

const isNightLine = (name: string | number): boolean => {
  if (!name) return false;
  const clean = String(name).trim().toUpperCase();
  return clean.startsWith('N') || /^4\d{2}$/.test(clean);
};

const SEASONAL_LINE_IDS: string[] = [];

const getLineColor = (lineName: string, customTramColorProp?: string, customBusColorProp?: string, customNightColorProp?: string, customSeasonalColorProp?: string) => {
  // Read custom colors from cookies, localStorage, or props
  let tramColor = customTramColorProp || '#F7941F';
  let busColor = customBusColorProp || '#bd202e';
  let nightColor = customNightColorProp || '#000000';
  let seasonalColor = customSeasonalColorProp || '#38bdf8';
  
  if (typeof window !== 'undefined') {
    if (!customTramColorProp) {
      const tramMatch = document.cookie.match(/custom_tram_color=([^;]+)/);
      if (tramMatch) tramColor = decodeURIComponent(tramMatch[1]);
      else if (localStorage.getItem('custom_tram_color')) tramColor = localStorage.getItem('custom_tram_color')!;
    }
    
    if (!customBusColorProp) {
      const busMatch = document.cookie.match(/custom_bus_color=([^;]+)/);
      if (busMatch) busColor = decodeURIComponent(busMatch[1]);
      else if (localStorage.getItem('custom_bus_color')) busColor = localStorage.getItem('custom_bus_color')!;
    }

    if (!customNightColorProp) {
      const nightMatch = document.cookie.match(/custom_night_color=([^;]+)/);
      if (nightMatch) nightColor = decodeURIComponent(nightMatch[1]);
      else if (localStorage.getItem('custom_night_color')) nightColor = localStorage.getItem('custom_night_color')!;
    }

    if (!customSeasonalColorProp) {
      const seasonalMatch = document.cookie.match(/custom_seasonal_color=([^;]+)/);
      if (seasonalMatch) seasonalColor = decodeURIComponent(seasonalMatch[1]);
      else if (localStorage.getItem('custom_seasonal_color')) seasonalColor = localStorage.getItem('custom_seasonal_color')!;
    }
  }

  const rawClean = String(lineName || '').trim();
  const clean = formatLineName(rawClean);

  if (clean === '100' || rawClean === '100') return busColor;

  // Metro lines (M1, U1, ...) -> Violet
  if (/^M\d/.test(clean) || /^M\d/.test(rawClean) || /^U\d/.test(clean)) {
    return '#8b5cf6';
  }

  // Check if line is seasonal
  if (SEASONAL_LINE_IDS.includes(clean) || SEASONAL_LINE_IDS.includes(rawClean)) {
    return seasonalColor;
  }

  // Check if line is night line
  if (isNightLine(clean) || isNightLine(rawClean)) {
    return nightColor;
  }

  if (/^S\d/.test(clean) || /^S\d/.test(rawClean)) {
    return '#10b981';
  }

  // Look up in predefined LINES
  const predefined = LINES[clean] || LINES[rawClean] || Object.values(LINES).find(l => l.name === clean || l.name === rawClean);
  if (predefined) {
    if (predefined.name === '100') return busColor;
    if (SEASONAL_LINE_IDS.includes(predefined.name)) return seasonalColor;
    if (isNightLine(predefined.name)) return nightColor;
    if (predefined.type === 'train' || predefined.type === 'metro') return '#10b981';
    if (predefined.color) return predefined.color;
    if (predefined.type === 'tram') return tramColor;
    if (predefined.type === 'bus') return busColor;
  }

  // Fallback line color logic by number range
  const num = parseInt(clean, 10);
  if (!isNaN(num)) {
    if (num < 15) {
      return tramColor; // tram
    } else if (num >= 100) {
      return busColor; // bus
    }
  }
  
  if (clean.startsWith('T') || clean.startsWith('A')) {
    return tramColor; // tram substitute
  }

  return busColor; // default to bus
};

export const cleanDestinationName = (name: string): string => {
  if (!name) return 'Kierunek nieznany';
  let str = String(name).trim();

  // Strip "Kierunek:" or "Kierunek" prefix if present
  str = str.replace(/^(kierunek|kier\.|kier)\s*:?\s*/gi, '');

  // Strip trailing technical codes like " 4.41", " (4.41)", " [4.41]"
  str = str.replace(/\s*[\(\[]?\d+\.\d+[\)\]]?\s*$/, '');

  // Strip trailing post numbers like " 02", " 01", " (02)", "- 02", " 02", " 1", " (1)"
  str = str.replace(/\s*[\(\-]?\s*\d{1,2}\s*[\)]?\s*$/, '');

  // Strip trailing technical codes again in case post number was before tech code e.g. "01 4.41"
  str = str.replace(/\s*[\(\[]?\d+\.\d+[\)\]]?\s*$/, '');

  // Clean trailing punctuation/hyphens if left over
  str = str.replace(/\s*[\(\-]$/, '').trim();

  return str || name;
};

export function getVehicleDirectionName(v: any, language: string = 'pl'): string {
  if (!v) return language === 'pl' ? 'Nieznany' : (language === 'cs' ? 'Neznámý' : 'Unknown');

  const isValid = (val: any) => {
    if (!val) return false;
    const str = typeof val === 'string' ? val : String(val);
    const norm = str.trim().toLowerCase();
    if (!norm || norm === 'nieznany' || norm === 'nieznana' || norm === 'unknown' || norm === 'kierunek nieznany' || norm === 'kierunek: nieznany' || norm === 'kierunek' || norm === 'brak' || norm === 'brak danych' || norm === '0' || norm === '1' || norm === 'undefined' || norm === 'null' || norm === 'n/a' || norm === 'na' || norm === 'n / a') return false;
    return true;
  };

  if (isValid(v.direction)) return cleanDestinationName(v.direction);
  if (isValid(v.destination)) return cleanDestinationName(v.destination);
  if (isValid(v.headsign)) return cleanDestinationName(v.headsign);
  if (isValid(v.stopHeadsign)) return cleanDestinationName(v.stopHeadsign);
  if (isValid(v.headsignName)) return cleanDestinationName(v.headsignName);
  if (isValid(v.tripHeadsign)) return cleanDestinationName(v.tripHeadsign);
  if (isValid(v.endStop)) return cleanDestinationName(v.endStop);

  if (v.course) {
    if (isValid(v.course.headsign)) return cleanDestinationName(v.course.headsign);
    if (isValid(v.course.endStop)) return cleanDestinationName(v.course.endStop);
    if (v.course.stops && Array.isArray(v.course.stops) && v.course.stops.length > 0) {
      const lastStop = v.course.stops[v.course.stops.length - 1];
      if (lastStop && isValid(lastStop.name)) return cleanDestinationName(lastStop.name);
    }
  }

  if (v.stops && Array.isArray(v.stops) && v.stops.length > 0) {
    const lastStop = v.stops[v.stops.length - 1];
    if (lastStop && isValid(lastStop.name)) return cleanDestinationName(lastStop.name);
  }

  const lKey = v.lineId || v.line || v.routeId || v.routeShortName;
  if (lKey) {
    const cleanLKey = String(lKey).toUpperCase().replace(/#/g, '');
    const lineObj = (LINES[lKey] || LINES[cleanLKey] || Object.values(LINES).find((l: any) => l.name === lKey || l.id === lKey)) as any;
    if (lineObj) {
      if (v.direction === 1 || v.direction === '1' || v.directionId === 1 || v.directionId === '1') {
        if (isValid(lineObj.origin)) return cleanDestinationName(lineObj.origin);
      } else if (v.direction === 0 || v.direction === '0' || v.directionId === 0 || v.directionId === '0') {
        if (isValid(lineObj.destination)) return cleanDestinationName(lineObj.destination);
      }
    }
  }


  return language === 'pl' ? 'Nieznany' : (language === 'cs' ? 'Neznámý' : 'Unknown');
}

const normalizeHeadsign = (str: string) => {
  if (!str) return '';
  return cleanDestinationName(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

interface LiveMapProps {
  vehicles: Vehicle[];
  copyrightName?: string;
  selectedLineId: string | null;
  onSelectLine: (lineId: string | null) => void;
  selectedStop: TransitStop | null;
  onSelectStop: (stop: TransitStop | null) => void;
  mapStyle: 'light' | 'dark' | 'osm' | 'dark_osm';
  stops?: Record<string, TransitStop>;
  sidebarOpen: boolean;
  onToggleSidebar: (open: boolean) => void;
  onNavigateToSchedules?: () => void;
  showLinesBar?: boolean;
  onToggleLinesBar?: (val: boolean) => void;
  selectedVehicleId?: string | null;
  onSelectVehicleId?: (id: string | null) => void;
  linesLoaded?: number;

  // New preference props
  language?: 'pl' | 'en' | 'cs';
  theme?: 'light' | 'dark' | 'midnight' | 'gray';
  disableStopArrows?: boolean;
  disableStopEmojis?: boolean;
  disableVehiclePopup?: boolean;
  roundMarkers?: boolean;
  showSideNumber?: boolean;
  onShowSideNumberChange?: (val: boolean) => void;
  showBrigadeNumber?: boolean;
  onShowBrigadeNumberChange?: (val: boolean) => void;
  showBrigadeInStopPanel?: boolean;
  onShowBrigadeInStopPanelChange?: (val: boolean) => void;
  showVehicleInStopPanel?: boolean;
  onShowVehicleInStopPanelChange?: (val: boolean) => void;
  showVehicleLabels?: boolean;
  onShowVehicleLabelsChange?: (val: boolean) => void;
  showDelay?: boolean;
  onShowDelayChange?: (val: boolean) => void;
  colorMarkersByDelay?: boolean;
  onColorMarkersByDelayChange?: (val: boolean) => void;
  dontMinimizeMarkers?: boolean;
  useDeviceTimeZone?: boolean;
  invertedPunctuality?: boolean;
  showOnlySelectedVehicle?: boolean;
  alwaysShowHoverInfo?: boolean;
  hideOtherStopsOnSelect?: boolean;
  firebasePhotos?: Record<string, any>;
  selectedCity?: 'Praha' | 'Roma' | 'Milano' | 'Ostrawa' | 'Wiedeń' | 'Barcelona';
  noGps?: boolean;
  dataStale?: boolean;
  onSelectCity?: (city: 'Praha' | 'Roma' | 'Milano' | 'Ostrawa' | 'Wiedeń' | 'Barcelona') => void;
  historicOpen?: boolean;
  onToggleHistoric?: (open: boolean) => void;
  disableRouteLoadingBuffer?: boolean;
  hideStopNamesInRoutePanel?: boolean;
  showRouteStopLabels?: boolean;
  showStopNumbersInRoutePanel?: boolean;
  useDelayColorForEverything?: boolean;
  useDelayColorForPanel?: boolean;
  onUseDelayColorForPanelChange?: (val: boolean) => void;
  enableStopTimetableTestPanel?: boolean;
  useDelayColorForRoute?: boolean;
  horizontalScheduleLayout?: boolean;
  onOpenAdminSecretMode?: () => void;
  historicVehicles?: any[];
  mainButtonConfig?: CustomMainButtonConfig;
  onSaveMainButtonConfig?: (config: CustomMainButtonConfig) => void;
  hiddenStops?: string[];
  showAccessTrips?: boolean;
  hideArrivalsAtTerminalStops?: boolean;
  onHideArrivalsAtTerminalStopsChange?: (val: boolean) => void;
  hideDepartedDelay?: boolean;
  customTramColor?: string;
  customBusColor?: string;
  customNightColor?: string;
  customSeasonalColor?: string;
  vehicleConfigs?: Record<string, any>;
  regions?: any[];
  editingRegion?: any | null;
  tempVisibleRegionIds?: string[];
  onCancelEditingRegion?: () => void;
  onSaveEditingRegion?: (id: string, points: { lat: number, lng: number }[], name: string, exceptions: string, enabled: boolean) => void;
  disableShowRoute?: boolean;
  enableOfflineShowRoute?: boolean;
  historicButtonRanges?: any[];
  historicButtonConstants?: { alwaysSatSunHol: boolean; alwaysWeekdays: boolean };
  arrowModeEnabled?: boolean;
  firebaseStopArrows?: Record<string, { stopId: string; stopDirection?: number | null }>;
  showFinishedCheckmarks?: boolean;
  disableNearbyMarkers?: boolean;
  clientCheckedStops?: string[];
  vehicleInfoEmojis?: VehicleInfoEmojis;
  changelogVersion?: string | null;
  onOpenChangelog?: () => void;
  customStops?: Record<string, CustomDummyStop>;
  customRoutes?: Record<string, CustomDummyRoute>;
  dummyVehicleInfo?: Record<string, any>;
  onOpenPhotographersModal?: () => void;
  isAdminSecretMode?: boolean;
  apiDiagnosticsEnabled?: boolean;
  onToggleApiDiagnostics?: (val?: boolean) => void;
}

export function getLineUnavailableStatus(
  selectedVehicle: any,
  selectedCourse: any,
  selectedLineId: string | null,
  customRoutes: Record<string, any> | undefined
) {
  // Identify if entity is explicitly a dummy / custom route or dummy vehicle
  const isCustomOrDummy = !!(
    selectedVehicle?.isDummy ||
    selectedVehicle?.isCustom ||
    selectedVehicle?.isCustomDummy ||
    selectedVehicle?.customRouteId ||
    selectedCourse?.isDummy ||
    selectedCourse?.isCustom ||
    selectedCourse?.isCustomDummy ||
    selectedCourse?.customRouteId
  );

  if (selectedVehicle?.isUnavailableForPassengers && (isCustomOrDummy || selectedVehicle?.isDummy || selectedVehicle?.isCustom)) {
    return {
      isUnavailable: true,
      warningText: selectedVehicle?.unavailableWarningText || 'Uwaga: Linia niedostępna dla podróżnych'
    };
  }

  if (selectedCourse?.isUnavailableForPassengers && (isCustomOrDummy || selectedCourse?.isDummy || selectedCourse?.isCustom)) {
    return {
      isUnavailable: true,
      warningText: selectedCourse?.unavailableWarningText || 'Uwaga: Linia niedostępna dla podróżnych'
    };
  }

  if (customRoutes) {
    const customRouteId = (
      selectedVehicle?.customRouteId ||
      selectedCourse?.customRouteId ||
      selectedVehicle?.customRouteName ||
      selectedCourse?.customRouteName ||
      (isCustomOrDummy ? selectedVehicle?.lineId || selectedCourse?.lineId : null)
    );

    if (customRouteId) {
      const cIdNorm = String(customRouteId).trim().toUpperCase();
      const matchedRoute = customRoutes[cIdNorm] || Object.values(customRoutes).find((r: any) =>
        r && (
          String(r.id || '').trim().toUpperCase() === cIdNorm ||
          String(r.lineId || '').trim().toUpperCase() === cIdNorm ||
          String(r.name || '').trim().toUpperCase() === cIdNorm
        )
      );

      if (matchedRoute && (matchedRoute.isCustom || matchedRoute.isDummy) && matchedRoute.isUnavailableForPassengers) {
        return {
          isUnavailable: true,
          warningText: matchedRoute.unavailableWarningText || 'Uwaga: Linia niedostępna dla podróżnych'
        };
      }
    }

    if (selectedLineId) {
      const selKey = String(selectedLineId).trim().toUpperCase();
      const matchedRoute = customRoutes[selKey] || Object.values(customRoutes).find((r: any) =>
        r && (r.isCustom || r.isDummy) && (
          String(r.id || '').trim().toUpperCase() === selKey ||
          String(r.lineId || '').trim().toUpperCase() === selKey
        )
      );

      if (matchedRoute && (matchedRoute.isCustom || matchedRoute.isDummy) && matchedRoute.isUnavailableForPassengers) {
        return {
          isUnavailable: true,
          warningText: matchedRoute.unavailableWarningText || 'Uwaga: Linia niedostępna dla podróżnych'
        };
      }
    }
  }

  return {
    isUnavailable: false,
    warningText: 'Uwaga: Linia niedostępna dla podróżnych'
  };
}

export function getVehicleConfig(sideNumber: string | undefined, vehicleConfigs: Record<string, any> | undefined) {
  if (!sideNumber || !vehicleConfigs) return null;
  const cleanSideNum = sideNumber.replace('#', '').trim();
  const sideNumInt = parseInt(cleanSideNum, 10);

  // 1. Check exact matches first
  if (vehicleConfigs[cleanSideNum]) {
    return vehicleConfigs[cleanSideNum];
  }

  // 2. Check range/interval matches (e.g. "2100-2200" or "2500-2600")
  for (const key of Object.keys(vehicleConfigs)) {
    if (key.includes('-')) {
      const parts = key.split('-');
      if (parts.length === 2) {
        const start = parseInt(parts[0].trim(), 10);
        const end = parseInt(parts[1].trim(), 10);
        if (!isNaN(start) && !isNaN(end) && !isNaN(sideNumInt)) {
          if (sideNumInt >= start && sideNumInt <= end) {
            return vehicleConfigs[key];
          }
        }
      }
    }
  }

  return null;
}

function darkenColor(hex: string, percent: number): string {
  hex = hex.replace(/^\s*#|\s*$/g, '');
  if (hex.length === 3) {
    hex = hex.replace(/(.)/g, '$1$1');
  }
  let r = parseInt(hex.substring(0, 2), 16);
  let g = parseInt(hex.substring(2, 4), 16);
  let b = parseInt(hex.substring(4, 6), 16);

  r = Math.max(0, Math.min(255, Math.floor(r * (1 - percent / 100))));
  g = Math.max(0, Math.min(255, Math.floor(g * (1 - percent / 100))));
  b = Math.max(0, Math.min(255, Math.floor(b * (1 - percent / 100))));

  const rHex = r.toString(16).padStart(2, '0');
  const gHex = g.toString(16).padStart(2, '0');
  const bHex = b.toString(16).padStart(2, '0');

  return `#${rHex}${gHex}${bHex}`;
}

export function getVehicleStatusHex(delayMinutes: number | undefined | null): string {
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
  if (delayMinutes <= 15) {
    return '#991b1b'; // Dark Red (Opóźniony krytycznie, 11 do 15 min)
  }
  if (delayMinutes <= 25) {
    return '#800020'; // Burgundy (Opóźniony ekstremalnie, 16 do 25 min)
  }
  return '#000000'; // Black (Katastrofalne opóźnienie, >= 26 min)
}

export function getDelayColorHex(
  delayMinutes: number | undefined | null,
  colorMarkersByDelay: boolean = false,
  invertedPunctuality: boolean = false
): string {
  if (delayMinutes === undefined || delayMinutes === null) {
    return '#64748b'; // Gray for no data
  }

  if (colorMarkersByDelay) {
    let hex = getVehicleStatusHex(delayMinutes);
    if (invertedPunctuality) {
      if (hex === '#ef4444' || hex === '#991b1b' || hex === '#800020' || hex === '#f97316' || hex === '#eab308') {
        hex = '#10b981';
      } else if (hex === '#10b981') {
        hex = '#ef4444';
      }
    }
    return hex;
  } else {
    // Podstawowe opóźnienia:
    // Opóźnienie (> 0 min): Czerwony (#ef4444)
    // Przyspieszenie (< 0 min): Jasny niebieski (#38bdf8)
    // O czasie (0 min): Zielony (#10b981)
    let status: 'red' | 'blue' | 'green' = 'green';
    if (delayMinutes > 0) {
      status = 'red';
    } else if (delayMinutes < 0) {
      status = 'blue';
    }

    if (invertedPunctuality) {
      if (status === 'red') status = 'green';
      else if (status === 'green') status = 'red';
    }

    if (status === 'red') return '#ef4444';
    if (status === 'blue') return '#38bdf8';
    return '#10b981';
  }
}

function getEnrichedSpecs(v: Vehicle, firebasePhotos?: Record<string, any>, dummyVehicleInfo?: Record<string, any>, vehicleConfigs?: Record<string, any>): any {
  if (!v) return {} as any;
  const sideNumStr = String(v.sideNumber || '').trim();
  const sideNumClean = sideNumStr.replace(/^[-\s#]+/, '').trim();
  const sideWithoutZeros = sideNumClean.replace(/^0+/, '');
  const vLineId = String(v.lineId || (v as any).line || '').trim();
  const vBrigade = String(v.brigade || '').trim();
  const isTram = v.type === 'tram';

  // 1. FIRST check if custom/user photo exists in Firebase
  let fbPhotoVal: any = null;
  if (firebasePhotos && Object.keys(firebasePhotos).length > 0) {
    fbPhotoVal = firebasePhotos[sideNumStr] 
      || firebasePhotos[sideNumClean] 
      || (sideWithoutZeros ? firebasePhotos[sideWithoutZeros] : null)
      || firebasePhotos[`#${sideNumClean}`];
  }

  let hasFirebasePhoto = false;
  let photos: Array<{ url: string; copyright?: string }> = [];

  if (fbPhotoVal) {
    hasFirebasePhoto = true;
    if (typeof fbPhotoVal === 'object' && fbPhotoVal.url) {
      photos = [{ url: fbPhotoVal.url, copyright: fbPhotoVal.copyright || fbPhotoVal.author || 'Fotograf Albatrosova' }];
    } else if (typeof fbPhotoVal === 'string' && fbPhotoVal.trim()) {
      photos = [{ url: fbPhotoVal.trim(), copyright: 'Fotograf Albatrosova' }];
    }
  }

  // 2. Check if there is a dummy vehicle info entry
  let dummyMatch: any = null;
  if (dummyVehicleInfo && Object.keys(dummyVehicleInfo).length > 0) {
    const normLineUpper = vLineId.toUpperCase();
    const normLineLower = vLineId.toLowerCase();

    dummyMatch = dummyVehicleInfo[`line_${normLineUpper}`]
      || dummyVehicleInfo[`line_${normLineLower}`]
      || dummyVehicleInfo[normLineUpper]
      || dummyVehicleInfo[normLineLower]
      || dummyVehicleInfo[v.id]
      || dummyVehicleInfo[sideNumStr]
      || dummyVehicleInfo[sideNumClean]
      || (vBrigade ? dummyVehicleInfo[vBrigade] : undefined)
      || (vBrigade ? dummyVehicleInfo[vBrigade.toUpperCase()] : undefined);

    if (!dummyMatch) {
      dummyMatch = Object.values(dummyVehicleInfo).find((entry: any) => {
        if (!entry) return false;
        const eTargetId = String(entry.targetId || '').trim().toLowerCase();
        const eKey = String(entry.key || '').trim().toLowerCase();
        const normLine = normLineLower;
        const normSide = sideNumClean.toLowerCase();
        const normBrig = vBrigade.toLowerCase();

        const cleanKeyLine = eKey.replace(/^line_/, '').trim();
        const cleanTargetId = eTargetId.replace(/^line_/, '').trim();

        if (entry.targetType === 'line' || eKey.startsWith('line_')) {
          return (
            (normLine && (cleanTargetId === normLine || cleanKeyLine === normLine)) ||
            (normSide && (cleanTargetId === normSide || cleanKeyLine === normSide))
          );
        } else {
          return (
            (eTargetId && (eTargetId === normSide || (normBrig && eTargetId === normBrig) || eTargetId === normLine)) ||
            (eKey && (eKey === normSide || (normBrig && eKey === normBrig) || eKey === normLine))
          );
        }
      });
    }
  }

  // Photos: only an exact photo of this specific vehicle (Firebase, keyed by
  // side number). Generic model photos show a different vehicle — no photo instead.

  // If this is a dummy vehicle match or dummy vehicle
  if (dummyMatch || v.isDummy) {
    const brand = dummyMatch?.brand || (v as any).brand || '';
    const model = dummyMatch?.model || (v as any).model || '';
    const year = dummyMatch?.year || (v as any).year || '';
    const trivia = dummyMatch?.trivia || (v as any).trivia || '';
    const description = dummyMatch?.description || (v as any).description || '';
    const carrier = dummyMatch?.carrier || (v as any).carrier || '';
    const vehicleType = dummyMatch?.vehicleType || v.type || 'bus';

    return {
      sideNumber: cleanSideNumber(v.sideNumber),
      type: vehicleType,
      typeName: vehicleType === 'tram' ? 'Tramwaj' : (vehicleType === 'train' || vehicleType === 'metro' ? 'Pociąg' : 'Autobus'),
      brand,
      model,
      year,
      carrier,
      trivia,
      description,
      photos,
      photo: photos[0]?.url || '',
      copyright: photos[0]?.copyright || '',
      isDummyMatch: true,
      hasFirebasePhoto,
      apiPhotoHidden: false
    };
  }

  // For real API vehicles: Ostrava has its own specs database
  const isOstravaVehicle = Boolean(
    v.cityName === "Ostrawa" ||
    v.cityName === "Ostrava" ||
    v.regionId === "ostrava" ||
    String(v.id || "").startsWith("OST_") ||
    String(v.id || "").startsWith("OSTRAVA_")
  );
  const apiSpecs = isOstravaVehicle 
    ? getOstravaVehicleSpecs(v.sideNumber, v) 
    : getVehicleSpecs(v.sideNumber, v);

  // Check vehicleConfigs override from custom DB
  let cfgMatch: any = null;
  if (vehicleConfigs && Object.keys(vehicleConfigs).length > 0) {
    const candidateKeys = [sideNumStr, sideNumClean, sideWithoutZeros, v.id];
    for (const k of candidateKeys) {
      if (k && vehicleConfigs[k]) {
        cfgMatch = vehicleConfigs[k];
        break;
      }
    }
  }
  let brand = cfgMatch?.brand || ((apiSpecs.brand && apiSpecs.brand !== 'N/A') ? apiSpecs.brand : ((v as any).brand || ''));
  let model = cfgMatch?.model || ((apiSpecs.model && apiSpecs.model !== 'N/A') ? apiSpecs.model : ((v as any).model || ''));
  let year = cfgMatch?.year || ((apiSpecs.year && apiSpecs.year > 0) ? apiSpecs.year : ((v as any).year || ''));
  let carrier = cfgMatch?.carrier || apiSpecs.carrier || (v as any).carrier || '';
  const status = apiSpecs.status || (v as any).status || '';

  const hasApiPhoto = Boolean(apiSpecs.photo || (apiSpecs.photos && apiSpecs.photos.length > 0));
  // If a Firebase photo is added, hide the API photo
  const apiPhotoHidden = hasFirebasePhoto && hasApiPhoto;

  const finalPhotos = photos;

  return {
    sideNumber: cleanSideNumber(v.sideNumber),
    type: v.type,
    typeName: apiSpecs.transportationType || (isTram ? 'Tramwaj' : ((v.type === 'train' || v.type === 'metro') ? 'Pociąg' : 'Autobus')),
    brand,
    model,
    year,
    carrier,
    status,
    transportationType: apiSpecs.transportationType,
    vehicleCharacteristics: apiSpecs.vehicleCharacteristics,
    bidirectional: (v.type === 'bus' || !isTram) ? undefined : apiSpecs.bidirectional,
    historicVehicle: apiSpecs.historicVehicle,
    length: apiSpecs.length,
    seats: apiSpecs.seats,
    standingPlaces: apiSpecs.standingPlaces,
    hasAc: apiSpecs.hasAc,
    monitoring: apiSpecs.monitoring,
    internalMonitor: apiSpecs.internalMonitor,
    floorHeight: apiSpecs.floorHeight,
    hasLowFloor: apiSpecs.hasLowFloor,
    kneelingMechanism: apiSpecs.kneelingMechanism,
    wheelchairsRamp: apiSpecs.wheelchairsRamp,
    usb: apiSpecs.usb,
    voiceAnnouncements: apiSpecs.voiceAnnouncements,
    aed: apiSpecs.aed,
    bikeHolders: apiSpecs.bikeHolders,
    ticketMachine: apiSpecs.ticketMachine,
    patron: apiSpecs.patron,
    url: apiSpecs.url,
    passengersDoors: apiSpecs.passengersDoors,
    driveType: apiSpecs.driveType,
    photos: finalPhotos,
    photo: finalPhotos[0]?.url || '',
    copyright: finalPhotos[0]?.copyright || '',
    trivia: (v as any).trivia || apiSpecs.trivia || '',
    description: (v as any).description || apiSpecs.description || '',
    isDummyMatch: false,
    hasFirebasePhoto,
    apiPhotoHidden
  };
}

const GpsAgeText = ({ lastUpdate }: { lastUpdate: number }) => {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const update = () => {
      setSeconds(Math.max(0, Math.round((Date.now() - lastUpdate) / 1000)));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => {
      clearInterval(interval);
    };
  }, [lastUpdate]);

  return (
    <span>
      Akt. GPS: {seconds === 0 ? 'przed chwilą' : seconds === 1 ? '1 sekundę temu' : `${seconds} sek. temu`}
    </span>
  );
};

export default function LiveMap({
  vehicles,
  selectedLineId,
  onSelectLine,
  selectedStop,
  onSelectStop,
  mapStyle,
  stops,
  sidebarOpen,
  onToggleSidebar,
  onNavigateToSchedules,
  showLinesBar = false,
  onToggleLinesBar,
  selectedVehicleId,
  onSelectVehicleId,
  linesLoaded = 0,

  // New preference props with safe defaults
  language = 'pl',
  theme = 'dark',
  disableStopArrows = false,
  disableStopEmojis = false,
  disableVehiclePopup = false,
  roundMarkers = false,
  showSideNumber = true,
  onShowSideNumberChange,
  showBrigadeNumber = false,
  onShowBrigadeNumberChange,
  showBrigadeInStopPanel = false,
  onShowBrigadeInStopPanelChange,
  showVehicleInStopPanel = false,
  onShowVehicleInStopPanelChange,
  showVehicleLabels = true,
  onShowVehicleLabelsChange,
  showDelay = true,
  onShowDelayChange,
  colorMarkersByDelay = false,
  onColorMarkersByDelayChange,
  dontMinimizeMarkers = false,
  useDeviceTimeZone = true,
  invertedPunctuality = false,
  showOnlySelectedVehicle = false,
  alwaysShowHoverInfo = false,
  hideOtherStopsOnSelect = false,
  firebasePhotos = {},
  selectedCity = 'Praha',
  noGps = false,
  dataStale = false,
  onSelectCity,
  historicOpen: externalHistoricOpen,
  onToggleHistoric: onExternalToggleHistoric,
  disableRouteLoadingBuffer = false,
  hideStopNamesInRoutePanel = false,
  showRouteStopLabels = true,
  showStopNumbersInRoutePanel = false,
  useDelayColorForEverything = false,
  useDelayColorForPanel = false,
  onUseDelayColorForPanelChange,
  enableStopTimetableTestPanel = false,
  useDelayColorForRoute = false,
  horizontalScheduleLayout = false,
  onOpenAdminSecretMode,
  historicVehicles,
  hiddenStops = [],
  showAccessTrips = false,
  hideArrivalsAtTerminalStops = false,
  onHideArrivalsAtTerminalStopsChange,
  hideDepartedDelay = false,
  customTramColor = '#F7941F',
  customBusColor = '#bd202e',
  customNightColor = '#000000',
  customSeasonalColor = '#38bdf8',
  vehicleConfigs = {},
  regions = [],
  editingRegion = null,
  tempVisibleRegionIds = [],
  onCancelEditingRegion,
  onSaveEditingRegion,
  disableShowRoute = false,
  enableOfflineShowRoute = false,
  historicButtonRanges = [],
  historicButtonConstants = { alwaysSatSunHol: false, alwaysWeekdays: false },
  mainButtonConfig,
  onSaveMainButtonConfig,
  copyrightName = 'Albatrosova',
  arrowModeEnabled = false,
  firebaseStopArrows = {},
  showFinishedCheckmarks = false,
  disableNearbyMarkers = false,
  clientCheckedStops = [],
  vehicleInfoEmojis = DEFAULT_VEHICLE_INFO_EMOJIS,
  changelogVersion = null,
  onOpenChangelog,
  customStops = {},
  customRoutes = {},
  dummyVehicleInfo = {},
  onOpenPhotographersModal,
  isAdminSecretMode = false,
  apiDiagnosticsEnabled = false,
  onToggleApiDiagnostics
}: LiveMapProps) {
  const [apiDiagnosticsData, setApiDiagnosticsData] = useState<ApiDiagnosticsData | null>(null);
  const lastKnownGpsRef = useRef<Record<string, {
    lat: number;
    lng: number;
    lastSeenTime: number;
    vehicle: Vehicle;
  }>>({});
  const [dummyBrigadeControls, setDummyBrigadeControls] = useState<Record<string, any>>({});
  const [dummyTicker, setDummyTicker] = useState<number>(0);

  useEffect(() => {
    try {
      const controlsRef = ref(customRtdb, 'dummy_brigade_controls');
      const unsubscribe = onValue(controlsRef, (snapshot) => {
        setDummyBrigadeControls(snapshot.val() || {});
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Error subscribing to dummy_brigade_controls in LiveMap:", err);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setDummyTicker(prev => prev + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const dummyVehicles = useMemo(() => {
    return calculateDummyVehicles(customStops, customRoutes, dummyBrigadeControls, dummyVehicleInfo);
  }, [customStops, customRoutes, dummyBrigadeControls, dummyVehicleInfo, dummyTicker]);

  const effectiveVehicles = useMemo(() => {
    let baseVehicles = [...vehicles];
    if (dummyVehicles && dummyVehicles.length > 0) {
      baseVehicles = [...baseVehicles, ...dummyVehicles];
    }

    const now = Date.now();
    const incomingActiveMap = new Map<string, Vehicle>();
    
    baseVehicles.forEach(v => {
      const lat = Number(v.lat);
      const lng = Number(v.lng ?? (v as any).lon ?? (v as any).longitude);
      const isOfflineNoGps = Boolean(
        v.isOffline ||
        (v as any).isNoGps ||
        (v as any).isGpsOffline ||
        v.id === 'offline-course' ||
        v.direction === 'Pojazd nie nadaje GPS w tym momencie'
      );
      const isDummy = Boolean(
        v.isDummy ||
        v.isSimulated ||
        String(v.id || '').startsWith('dummy') ||
        String(v.id || '').startsWith('sim_')
      );
      
      const hasGps = !isOfflineNoGps && typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng) && lat !== 0 && lng !== 0;
      
      if (hasGps && !isDummy) {
        lastKnownGpsRef.current[v.id] = {
          lat,
          lng,
          lastSeenTime: now,
          vehicle: { ...v }
        };
        (v as any).gpsOffline = false;
        (v as any).lastGpsTime = now;
      }
      
      incomingActiveMap.set(v.id, v);
    });

    Object.entries(lastKnownGpsRef.current).forEach(([id, entry]) => {
      const elapsed = now - entry.lastSeenTime;
      if (elapsed > 5 * 60 * 1000) {
        delete lastKnownGpsRef.current[id];
        return;
      }
      
      const current = incomingActiveMap.get(id);
      const isMissing = !current;
      const isNoGpsNow = current && (
        current.isOffline ||
        (current as any).isNoGps ||
        (current as any).isGpsOffline ||
        current.direction === 'Pojazd nie nadaje GPS w tym momencie'
      );
      
      if (isMissing || isNoGpsNow) {
        const revived: Vehicle = current ? { ...current } : { ...entry.vehicle };
        revived.lat = entry.lat;
        revived.lng = entry.lng;
        (revived as any).gpsOffline = true;
        (revived as any).lastGpsTime = entry.lastSeenTime;
        revived.isOffline = false;
        (revived as any).isNoGps = false;
        (revived as any).isGpsOffline = false;
        if (revived.direction === 'Pojazd nie nadaje GPS w tym momencie') {
          revived.direction = entry.vehicle.direction || 'Brak danych';
        }
        incomingActiveMap.set(id, revived);
      }
    });
    
    baseVehicles = Array.from(incomingActiveMap.values());

    return baseVehicles;
  }, [vehicles, dummyVehicles]);

  const effectiveLinesList = useMemo(() => {
    const result: Record<string, any> = { ...LINES };
    if (customRoutes) {
      Object.values(customRoutes).forEach((cr: any) => {
        if (cr && (cr.lineId || cr.id || cr.name)) {
          const id = cr.lineId || cr.id || cr.name;
          result[id] = {
            id: id,
            name: cr.name || id,
            type: cr.type || 'bus',
            color: cr.color || '#3b82f6',
            origin: cr.origin || cr.fromStop || 'Start',
            destination: cr.destination || cr.toStop || 'Koniec',
            ...(result[id] || {})
          };
        }
      });
    }
    return result;
  }, [customRoutes]);

  const getCustomLineColor = useCallback((lineId: string | undefined | null): string => {
    if (!lineId) return '#bd202e';
    const rawStr = String(lineId).trim();
    const cleanLine = rawStr.toUpperCase();

    // 1. Check customRoutes directly
    if (customRoutes) {
      const matchedRoute = Object.values(customRoutes).find((r: any) => 
        r && (
          String(r.lineId || '').trim().toUpperCase() === cleanLine || 
          String(r.id || '').trim().toUpperCase() === cleanLine
        ) && r.color
      );
      if (matchedRoute && matchedRoute.color) {
        return matchedRoute.color;
      }
    }

    // 2. Check customStops for stops associated with this lineId
    if (customStops) {
      const matchedStop = Object.values(customStops).find((st: any) => {
        if (!st || !st.color) return false;
        if (st.lines && Array.isArray(st.lines)) {
          return st.lines.some((l: string) => String(l).trim().toUpperCase() === cleanLine);
        }
        if (st.departures && Array.isArray(st.departures)) {
          return st.departures.some((dep: any) => String(dep.lineId || '').trim().toUpperCase() === cleanLine);
        }
        return false;
      });
      if (matchedStop && matchedStop.color) {
        return matchedStop.color;
      }
    }

    // 3. Fallback to standard getLineColor
    return getLineColor(rawStr, customTramColor, customBusColor, customNightColor, customSeasonalColor);
  }, [customRoutes, customStops, customTramColor, customBusColor, customNightColor, customSeasonalColor]);
  const trackedSidesSetForFilter = useMemo(() => {
    const set = new Set<string>();
    if (mainButtonConfig?.trackedRangesEnabled === false) {
      return set;
    }
    const { cleanSides: sides } = expandTrackedItemsToSides(
      mainButtonConfig?.trackedRanges,
      mainButtonConfig?.trackedVehicleNumbers
    );
    for (const s of sides) {
      const clean = s.replace('#', '').trim().toLowerCase();
      if (clean) set.add(clean);
      // Also add numeric/un-prefixed part if prefixed (e.g. for "3_1011", also add "1011")
      if (clean.includes('_')) {
        const withoutPfx = clean.split('_')[1];
        if (withoutPfx) set.add(withoutPfx);
      }
    }
    return set;
  }, [mainButtonConfig?.trackedRangesEnabled, mainButtonConfig?.trackedRanges, mainButtonConfig?.trackedVehicleNumbers]);

  const isVehicleMatchedByEyeFilter = useCallback((v: Vehicle) => {
    if (!mainButtonConfig?.customVehicleFilterActive) return true;

    const vSideClean = String(v.sideNumber || '').replace('#', '').trim().toLowerCase();
    const vIdClean = String(v.id || '').replace('#', '').trim().toLowerCase();

    // 1. Check automatic scan set
    if (trackedSidesSetForFilter.size > 0) {
      if ((vSideClean && trackedSidesSetForFilter.has(vSideClean)) || (vIdClean && trackedSidesSetForFilter.has(vIdClean))) {
        return true;
      }
      if (vSideClean) {
        for (const ts of trackedSidesSetForFilter) {
          if (vSideClean === ts || vSideClean.endsWith(ts) || ts.endsWith(vSideClean)) {
            return true;
          }
        }
      }
    }

    // 2. Check custom vehicles list
    if (mainButtonConfig?.customVehicles && mainButtonConfig.customVehicles.length > 0) {
      const targetVehicles = mainButtonConfig.customVehicles.filter(cv => (cv as any).selectedForFilter !== false);
      if (targetVehicles.length > 0) {
        const vLine = String(v.lineId || '').trim().toLowerCase();
        const vBrig = String(v.brigade || '').replace(/^B/i, '').trim().toLowerCase();

        const matchedCustom = targetVehicles.some(cv => {
          const cvSide = String(cv.sideNumber || '').replace('#', '').trim().toLowerCase();
          const cvVehId = String(cv.vehicleId || cv.id || '').replace('#', '').trim().toLowerCase();
          const cvLine = String(cv.line || '').trim().toLowerCase();
          const cvBrig = String(cv.brigade || '').replace(/^B/i, '').trim().toLowerCase();

          if (cvVehId && (vIdClean === cvVehId || v.id === cv.vehicleId)) return true;
          if (cvSide && cvSide !== '—' && cvSide !== 'n.a' && cvSide !== 'n/a') {
            if (vSideClean === cvSide) return true;
            if (vSideClean.endsWith(cvSide) || cvSide.endsWith(vSideClean)) return true;
          }
          if (cvLine && cvLine !== '-' && cvLine !== 'brak linii' && vLine === cvLine) {
            if (cvBrig && cvBrig !== '—' && vBrig) {
              return vBrig === cvBrig;
            }
            return true;
          }
          return false;
        });

        if (matchedCustom) return true;
      }
    }

    return false;
  }, [mainButtonConfig?.customVehicleFilterActive, mainButtonConfig?.customVehicles, trackedSidesSetForFilter, selectedCity]);

  const customFilterMatchingVehicles = useMemo(() => {
    if (!mainButtonConfig?.customVehicleFilterActive) return [];
    return vehicles.filter(v => isVehicleMatchedByEyeFilter(v));
  }, [vehicles, mainButtonConfig?.customVehicleFilterActive, isVehicleMatchedByEyeFilter, selectedCity]);

  const historicVehiclesList = useMemo(() => {
    const rawList = historicVehicles || [];
    
    // We determine today's date to partition the cache properly
    const todayStr = getLocalDateStr();
    const cacheKey = `seen_historic_${todayStr}`;

    // Clean up older day caches
    if (typeof window !== 'undefined') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('seen_historic_') && key !== cacheKey) {
            localStorage.removeItem(key);
          }
        }
      } catch (e) {}
    }

    // Load today's cache
    let cached: Record<string, any> = {};
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(cacheKey);
        if (stored) {
          cached = JSON.parse(stored);
        }
      } catch (e) {
        console.warn("Failed to read historic cache:", e);
      }
    }

    const updatedCache: Record<string, any> = { ...cached };
    let cacheModified = false;

    const result = rawList.map((assignment: any) => {
      const match = vehicles.find((v: any) => {
        const vLine = String(v.lineId).trim().toLowerCase();
        const vBrig = String(v.brigade).trim().toLowerCase();
        const targetLine = String(assignment.line || '').trim().toLowerCase();
        const targetBrig = String(assignment.brigade || '').trim().toLowerCase();
        return vLine === targetLine && vBrig === targetBrig;
      });

      const cacheId = `${assignment.id || `${assignment.line}-${assignment.brigade}`}`;

      if (match) {
        const sideNum = match.sideNumber || 'Brak';
        const cleanSideNum = String(sideNum).replace('#', '');
        
        let model = match.model || 'Pojazd zabytkowy';
        let type = match.type || 'tram';
        
        let image = 'https://images.unsplash.com/photo-1549880181-56a44cf4a9a1?auto=format&fit=crop&w=400&q=80';
        if (cleanSideNum === '272') {
          model = 'Ring Tw269 (1930)';
          image = 'https://images.unsplash.com/photo-1532210317995-cc56d90177d9?auto=format&fit=crop&w=400&q=80';
        } else if (cleanSideNum === '1205') {
          model = 'Konstal 105N (1977)';
          image = 'https://images.unsplash.com/photo-1549880181-56a44cf4a9a1?auto=format&fit=crop&w=400&q=80';
        } else if (cleanSideNum === '003' || cleanSideNum === '3') {
          model = 'Jelcz 043 "Ogórek"';
          image = 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=400&q=80';
        } else {
          if (type === 'bus') {
            image = 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=400&q=80';
          } else {
            image = 'https://images.unsplash.com/photo-1549880181-56a44cf4a9a1?auto=format&fit=crop&w=400&q=80';
          }
        }

        const activeObj = {
          id: assignment.id,
          sideNumber: sideNum,
          model: model,
          type: type,
          line: match.lineId,
          brigade: match.brigade,
          image: image,
          status: 'W trasie',
          info: `Linia ${match.lineId}`,
          lat: match.lat,
          lng: match.lng,
          vehicleId: match.id,
          lastSeenTime: new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
        };

        // Update cache
        updatedCache[cacheId] = activeObj;
        cacheModified = true;

        return activeObj;
      } else {
        // If no match, check if we have it in today's cache (meaning it was seen today earlier)
        const cachedObj = updatedCache[cacheId];
        if (cachedObj) {
          return {
            ...cachedObj,
            status: 'Offline',
            info: `Zakończył kurs o ${cachedObj.lastSeenTime || 'nieznanej'}`,
            lat: undefined,
            lng: undefined,
            vehicleId: undefined
          };
        }
        
        // If not in cache, we don't know its sideNumber/model yet, but we can still show a placeholder offline card for the assignment!
        return {
          id: assignment.id,
          sideNumber: '?',
          model: 'Pojazd zabytkowy',
          type: 'tram', // fallback
          line: assignment.line,
          brigade: assignment.brigade,
          image: 'https://images.unsplash.com/photo-1549880181-56a44cf4a9a1?auto=format&fit=crop&w=400&q=80',
          status: 'Offline',
          info: `Nie rozpoczęto kursu`,
          lat: undefined,
          lng: undefined,
          vehicleId: undefined
        };
      }
    });

    // Save updated cache if modified
    if (cacheModified && typeof window !== 'undefined') {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(updatedCache));
      } catch (e) {
        console.warn("Failed to write historic cache:", e);
      }
    }

    return result;
  }, [historicVehicles, vehicles]);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const cityPillMarkersRef = useRef<Record<string, L.Marker>>({});
  const stopMarkersRef = useRef<Record<string, L.Marker>>({});
  const stopMarkersListRef = useRef<L.Marker[]>([]);
  const routePolylineRef = useRef<L.Layer | null>(null);
  const activeLineStopsMarkersRef = useRef<L.Marker[]>([]);
  const cachedRealShapesRef = useRef<Record<string, [number, number][]>>({});
  const lastFittedLineIdRef = useRef<string | null>(null);
  const prevLineIdRef = useRef<string | null>(null);
  const prevCourseRef = useRef<any | null>(null);
  const shouldFitBoundsRef = useRef<boolean>(false);
  const stopBeforeCourseRef = useRef<TransitStop | null>(null);

  // Custom vehicle selection and tracking states
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [activeMessage, setActiveMessage] = useState<string | null>(null);
  const [showMessage, setShowMessage] = useState<boolean>(false);
  const [activePragueRouteStops, setActivePragueRouteStops] = useState<any[]>([]);

  const [panelGpsNoticeVisible, setPanelGpsNoticeVisible] = useState(true);
  const [panelGpsNoticeProgress, setPanelGpsNoticeProgress] = useState(100);

  useEffect(() => {
    if (selectedVehicle && (selectedVehicle.isNoGps || selectedVehicle.isDummy)) {
      setPanelGpsNoticeVisible(true);
      setPanelGpsNoticeProgress(100);
      const startTime = Date.now();
      const durationMs = 5000;
      const interval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const remainingPct = Math.max(0, ((durationMs - elapsed) / durationMs) * 100);
        setPanelGpsNoticeProgress(remainingPct);
        if (remainingPct <= 0) {
          setPanelGpsNoticeVisible(false);
          clearInterval(interval);
        }
      }, 30);
      return () => clearInterval(interval);
    } else {
      setPanelGpsNoticeVisible(false);
    }
  }, [selectedVehicle?.id]);

  useEffect(() => {
    if (!selectedVehicle && !selectedLineId) {
      setActivePragueRouteStops([]);
      return;
    }
    const targetLine = String(selectedVehicle?.lineId || selectedLineId || '').trim();
    if (!targetLine) {
      setActivePragueRouteStops([]);
      return;
    }

    let isMounted = true;
    const isPrague = selectedCity === 'Praha' || selectedVehicle?.cityName === 'Praha' || selectedVehicle?.companyCode === 'PID' || selectedVehicle?.regionId === 'prague' || String(selectedVehicle?.id || '').startsWith('PRG_') || String(selectedLineId || '').toUpperCase().startsWith('PID_');
    const isRome = selectedCity === 'Roma' || selectedVehicle?.cityName === 'Roma' || selectedVehicle?.regionId === 'rome' || String(selectedVehicle?.id || '').startsWith('RM_') || String(selectedVehicle?.id || '').startsWith('ROM_') || String(selectedVehicle?.id || '').startsWith('ROME_');
    const isMilano = selectedCity === 'Milano' || selectedVehicle?.cityName === 'Milano' || selectedVehicle?.regionId === 'milano' || String(selectedVehicle?.id || '').startsWith('MIL_') || String(selectedVehicle?.id || '').startsWith('MILANO_');
    const isOstrava = selectedCity === 'Ostrawa' || selectedVehicle?.cityName === 'Ostrawa' || selectedVehicle?.regionId === 'ostrava' || String(selectedVehicle?.id || '').startsWith('OST_') || String(selectedVehicle?.id || '').startsWith('OSTRAVA_');
    const isVienna = selectedCity === 'Wiedeń' || selectedVehicle?.cityName === 'Wiedeń' || selectedVehicle?.cityName === 'Wien' || selectedVehicle?.regionId === 'vienna' || String(selectedVehicle?.id || '').startsWith('WIEN_') || String(selectedVehicle?.id || '').startsWith('VIENNA_');
    const isBarcelona = selectedCity === 'Barcelona' || selectedVehicle?.cityName === 'Barcelona' || selectedVehicle?.regionId === 'barcelona' || String(selectedVehicle?.id || '').startsWith('BCN_');

    const trip = selectedVehicle?.tripId || selectedCourse?.tripId || '';
    const dir = selectedVehicle?.direction || selectedCourse?.direction || '';
    const carrier = selectedVehicle?.carrier || '';
    const trainNumber = (selectedVehicle as any)?.brigade || (selectedVehicle as any)?.trainNumber || selectedVehicle?.sideNumber || '';
    const headsign = (selectedVehicle as any)?.headsign || selectedVehicle?.direction || '';
    const dirId = (selectedVehicle as any)?.directionId !== undefined ? String((selectedVehicle as any).directionId) : '';
    const shapeId = (selectedVehicle as any)?.shapeId || '';

    const cleanLine = isPrague ? targetLine.replace(/^PID_/i, '').replace(/^L/, '') : targetLine;
    const cacheKey = `${selectedCity || 'city'}_${cleanLine}_${trip}_${dir}`;

    const cached = GLOBAL_PRAGUE_COURSE_CACHE.get(cacheKey) || GLOBAL_PRAGUE_COURSE_CACHE.get(`${selectedCity}_${cleanLine}`) || GLOBAL_PRAGUE_COURSE_CACHE.get(cleanLine) || GLOBAL_PRAGUE_COURSE_CACHE.get(targetLine);
    if (cached && Array.isArray(cached.stops) && cached.stops.length > 0) {
      setActivePragueRouteStops(cached.stops);
      return;
    }

    let fetchUrl = '';
    if (isRome) {
      const cleanRomeLine = cleanLine.replace(/^ROME_/i, '').replace(/^RM_/i, '').replace(/^ROM_/i, '').split('/')[0].trim();
      fetchUrl = `/api/rome/route-shape?lineId=${encodeURIComponent(cleanRomeLine)}&tripId=${encodeURIComponent(trip)}&direction=${encodeURIComponent(dir)}`;
    } else if (isMilano) {
      fetchUrl = `/api/milano/route-shape?lineId=${encodeURIComponent(cleanLine)}`;
    } else if (isOstrava) {
      const cleanOstravaLine = cleanLine.replace(/^OSTRAVA_/i, '').replace(/^OST_/i, '');
      const ostravaHeadsign = headsign || (selectedVehicle && (selectedVehicle.direction || (selectedVehicle as any).destination || (selectedVehicle as any).headsign)) || '';
      const ostravaDirId = dirId || (selectedVehicle && (selectedVehicle as any).directionId) || '';
      fetchUrl = `/api/ostrava/route-shape?lineId=${encodeURIComponent(cleanOstravaLine)}&destination=${encodeURIComponent(ostravaHeadsign)}&direction=${encodeURIComponent(dir)}&directionId=${encodeURIComponent(ostravaDirId)}&tripId=${encodeURIComponent(trip)}`;
    } else if (isVienna) {
      fetchUrl = `/api/vienna/route-shape?lineId=${encodeURIComponent(cleanLine.replace(/^WIEN_/i, '').replace(/^VIENNA_/i, ''))}`;
    } else if (isPrague) {
      fetchUrl = `/api/golemio/route-shape?lineId=${encodeURIComponent(cleanLine)}&tripId=${encodeURIComponent(trip)}&direction=${encodeURIComponent(dir)}`;
    } else if (isBarcelona) {
      fetchUrl = `/api/barcelona/route-shape?lineId=${encodeURIComponent(cleanLine)}&tripId=${encodeURIComponent(trip)}&direction=${encodeURIComponent(dir)}`;
    }

    if (fetchUrl) {
      fetch(fetchUrl)
        .then(res => res.json())
        .then(data => {
          if (isMounted && data && Array.isArray(data.stops) && data.stops.length > 0) {
            GLOBAL_PRAGUE_COURSE_CACHE.set(cacheKey, data);
            GLOBAL_PRAGUE_COURSE_CACHE.set(`${selectedCity}_${cleanLine}`, data);
            GLOBAL_PRAGUE_COURSE_CACHE.set(cleanLine, data);
            GLOBAL_PRAGUE_COURSE_CACHE.set(targetLine, data);
            setActivePragueRouteStops(data.stops);
          }
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
    };
  }, [selectedVehicle?.id, selectedVehicle?.lineId, selectedVehicle?.tripId, selectedVehicle?.direction, selectedLineId, selectedCity]);

  useEffect(() => {
    if (selectedVehicle) {
      const config = getVehicleConfig(selectedVehicle.sideNumber, vehicleConfigs);
      if (config && config.message && config.message.trim()) {
        setActiveMessage(config.message);
        setShowMessage(true);
        const timer = setTimeout(() => {
          setShowMessage(false);
        }, 3000);
        return () => clearTimeout(timer);
      } else {
        setActiveMessage(null);
        setShowMessage(false);
      }
    } else {
      setActiveMessage(null);
      setShowMessage(false);
    }
  }, [selectedVehicle?.id, vehicleConfigs]);

  // Sync selectedVehicleId prop from App / URL with selectedVehicle state
  useEffect(() => {
    if (!selectedVehicleId) {
      if (selectedVehicle && !isManualCourseSelected) {
        setSelectedVehicle(null);
      }
      return;
    }

    const targetIdStr = String(selectedVehicleId).trim().toLowerCase();
    
    // Search in main vehicles list
    let matched = (vehicles || []).find((v: any) => 
      String(v.id).toLowerCase() === targetIdStr ||
      String(v.sideNumber).toLowerCase() === targetIdStr ||
      String(v.id).toLowerCase() === `v-${targetIdStr}` ||
      String(v.sideNumber).toLowerCase() === targetIdStr.replace(/^v-/, '')
    );

    // Check dummy vehicles
    if (!matched && (dummyVehicles || []).length > 0) {
      matched = dummyVehicles.find((v: any) => 
        String(v.id).toLowerCase() === targetIdStr ||
        String(v.sideNumber).toLowerCase() === targetIdStr
      );
    }

    if (matched) {
      setSelectedVehicle(matched);
    }
  }, [selectedVehicleId, vehicles, dummyVehicles]);

  // Update browser address bar query parameters dynamically for deep linking
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      let changed = false;

      if (selectedVehicle?.id || selectedVehicle?.sideNumber) {
        const val = String(selectedVehicle.id || selectedVehicle.sideNumber);
        if (url.searchParams.get('vehicle') !== val) {
          url.searchParams.set('vehicle', val);
          changed = true;
        }
      } else if (url.searchParams.has('vehicle')) {
        url.searchParams.delete('vehicle');
        changed = true;
      }

      if (selectedStop?.id) {
        const val = String(selectedStop.id);
        if (url.searchParams.get('stop') !== val) {
          url.searchParams.set('stop', val);
          changed = true;
        }
      } else if (url.searchParams.has('stop')) {
        url.searchParams.delete('stop');
        changed = true;
      }

      if (changed) {
        window.history.replaceState({}, '', url.toString());
      }
    } catch (err) {
      // ignore
    }
  }, [selectedVehicle?.id, selectedVehicle?.sideNumber, selectedStop?.id]);

  const [rawSelectedCourse, setSelectedCourse] = useState<any>(null);
  const selectedCourse = useMemo(() => {
    if (!rawSelectedCourse) return null;
    const cleanStops = (rawSelectedCourse.stops || []).filter((stop: any) => {
      const idStr = String(stop.id || stop.stopId || '').trim();
      return !hiddenStops.includes(idStr);
    });
    return { ...rawSelectedCourse, stops: cleanStops };
  }, [rawSelectedCourse, hiddenStops]);
  const [historicClicksCount, setHistoricClicksCount] = useState<number>(0);
  const isFollowingRef = useRef<boolean>(true);
  const [isFollowing, setIsFollowing] = useState<boolean>(true);
  const userPannedAwayRef = useRef<boolean>(false);
  const [localRegionPoints, setLocalRegionPoints] = useState<{ lat: number; lng: number }[]>([]);
  const setFollowing = (val: boolean) => {
    isFollowingRef.current = val;
    setIsFollowing(val);
    userPannedAwayRef.current = !val;
  };
  const programmaticMoveRef = useRef<boolean>(false);
  const lastCenteredVehicleIdRef = useRef<string | null>(null);

  // Nearby multi-marker selection state
  const [nearbyMarkersModal, setNearbyMarkersModal] = useState<{
    isOpen: boolean;
    clickedLat: number;
    clickedLng: number;
    items: Array<{
      type: 'stop' | 'vehicle';
      id: string;
      name: string;
      stopCode?: string;
      onDemand?: boolean;
      lat: number;
      lng: number;
      item: any;
    }>;
  } | null>(null);

  const formatStopNumberDisplay = (stop: any) => {
    if (!stop) return '#92';
    const code = stop.stopCode || stop.code;
    if (code && String(code).trim() && String(code).trim() !== 'undefined' && String(code).trim() !== 'null') {
      return `#${String(code).trim()}`;
    }
    const idStr = String(stop.id || '').trim();
    if (!idStr) return '#92';
    
    if (/^\d{1,5}$/.test(idStr)) {
      return `#${idStr}`;
    }
    
    const digits = idStr.replace(/\D/g, '');
    if (digits.length > 0) {
      if (digits.length > 4) {
        const num = (parseInt(digits.slice(-3), 10) % 80) + 10;
        return `#${num}`;
      }
      return `#${digits}`;
    }
    
    return `#92`;
  };

  const getOffsetLatLng = (lat: number, lng: number, offsetPixelsY: number, targetZoom?: number): [number, number] => {
    if (!mapRef.current) return [lat, lng];
    try {
      const map = mapRef.current;
      const zoomVal = targetZoom !== undefined ? targetZoom : map.getZoom();
      if (typeof zoomVal !== 'number' || isNaN(zoomVal)) return [lat, lng];
      
      // Scale pixel offset when zoomed out (< 15) so that geographic shift remains bounded
      let effectiveOffset = offsetPixelsY;
      if (zoomVal < 15) {
        effectiveOffset = offsetPixelsY * Math.pow(0.5, 15 - zoomVal);
      }

      const point = map.project([lat, lng], zoomVal);
      if (!point || isNaN(point.x) || isNaN(point.y)) return [lat, lng];
      
      const shiftedPoint = L.point(point.x, point.y + effectiveOffset);
      if (!shiftedPoint || isNaN(shiftedPoint.x) || isNaN(shiftedPoint.y)) return [lat, lng];
      
      const result = map.unproject(shiftedPoint, zoomVal);
      if (!result || isNaN(result.lat) || isNaN(result.lng)) return [lat, lng];
      
      // Fallback if result coordinates are outside of reasonable Poland boundaries
      if (result.lat < 49 || result.lat > 56 || result.lng < 14 || result.lng > 25) {
        return [lat, lng];
      }
      
      return [result.lat, result.lng];
    } catch (e) {
      console.warn("Error in getOffsetLatLng:", e);
      return [lat, lng];
    }
  };

  const safeSetView = (coords: [number, number], zoomLevel: number, options?: L.ZoomPanOptions) => {
    if (mapRef.current) {
      programmaticMoveRef.current = true;
      mapRef.current.setView(coords, zoomLevel, options);
    }
  };

  const safeFlyTo = (coords: [number, number], zoomLevel: number, options?: L.ZoomPanOptions) => {
    if (mapRef.current) {
      programmaticMoveRef.current = true;
      mapRef.current.flyTo(coords, zoomLevel, options);
    }
  };
  const [vehiclePixelPos, setVehiclePixelPos] = useState<{ x: number; y: number } | null>(null);
  const [activeVehicleMenu, setActiveVehicleMenu] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [eyeFilterToast, setEyeFilterToast] = useState<string | null>(null);
  const prevFilterActiveRef = useRef<boolean | undefined>(mainButtonConfig?.customVehicleFilterActive);

  useEffect(() => {
    if (mainButtonConfig?.customVehicleFilterActive && !prevFilterActiveRef.current) {
      const count = customFilterMatchingVehicles.length;
      const vehicleText = count === 1 ? 'pojazd' : (count >= 2 && count <= 4) ? 'pojazdy' : 'pojazdów';
      setEyeFilterToast(`Wyświetlono ${count} ${vehicleText}`);
    } else if (!mainButtonConfig?.customVehicleFilterActive && prevFilterActiveRef.current) {
      setEyeFilterToast(null);
    }
    prevFilterActiveRef.current = mainButtonConfig?.customVehicleFilterActive;
  }, [mainButtonConfig?.customVehicleFilterActive, customFilterMatchingVehicles.length]);

  useEffect(() => {
    if (eyeFilterToast) {
      const timer = setTimeout(() => {
        setEyeFilterToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [eyeFilterToast]);
  const [vehicleInfoModalOpen, setVehicleInfoModalOpen] = useState<boolean>(false);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<{ url: string; title: string; copyright?: string } | null>(null);
  const [photoZoom, setPhotoZoom] = useState<number>(1);
  const [photoPan, setPhotoPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingPhoto, setIsDraggingPhoto] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastClosePanelTimeRef = useRef<number>(0);
  const touchStartRef = useRef<{ dist: number; zoom: number; x: number; y: number; lastTap: number }>({
    dist: 0,
    zoom: 1,
    x: 0,
    y: 0,
    lastTap: 0
  });

  const safeOpenFullscreenPhoto = (photoData: { url: string; title: string; copyright?: string }) => {
    if (Date.now() - lastClosePanelTimeRef.current < 700) return;
    setFullscreenPhoto(photoData);
  };

  const closeFullscreenPhoto = useCallback(() => {
    lastClosePanelTimeRef.current = Date.now();
    setFullscreenPhoto(null);
  }, []);

  useEffect(() => {
    if (fullscreenPhoto) {
      setPhotoZoom(1);
      setPhotoPan({ x: 0, y: 0 });
    }
  }, [fullscreenPhoto]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreenPhoto) {
        closeFullscreenPhoto();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fullscreenPhoto, closeFullscreenPhoto]);
  const [vehicleNoDataError, setVehicleNoDataError] = useState<boolean>(false);
  const [vehicleSubPage, setVehicleSubPage] = useState<'route' | 'info' | 'brigade' | 'timetable' | 'course_stops'>('route');
  const [expandedCourseData, setExpandedCourseData] = useState<any | null>(null);
  const [expandedCourseLoading, setExpandedCourseLoading] = useState<boolean>(false);

  // Auto-hide vehicle no-data error after 3.5 seconds
  useEffect(() => {
    if (vehicleNoDataError) {
      const timer = setTimeout(() => {
        setVehicleNoDataError(false);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [vehicleNoDataError]);

  const [isManualCourseSelected, setIsManualCourseSelected] = useState<boolean>(false);
  const isManualCourseSelectedRef = useRef<boolean>(false);
  isManualCourseSelectedRef.current = isManualCourseSelected;
  const bypassManualCourseResetRef = useRef<boolean>(false);
  const [timetableStop, setTimetableStop] = useState<any | null>(null);
  const [timetableDayTab, setTimetableDayTab] = useState<'weekday' | 'saturday' | 'sunday'>('weekday');
  const [realTimetableDepartures, setRealTimetableDepartures] = useState<any[] | null>(null);
  const [isLoadingRealTimetable, setIsLoadingRealTimetable] = useState<boolean>(false);
  const [rawBrigadeSchedule, setBrigadeSchedule] = useState<any[]>([]);
  const isAccessTrip = useCallback((course: any, idx?: number, total?: number) => {
    if (!course) return false;
    
    // Check route ID
    const rId = String(course.routeId || course.routeShortName || '').toUpperCase();
    
    // Detect if this is a tram route.
    // Tram routes are usually low numbers; the vehicle type is authoritative when present,
    // or specified by vehicle/route types.
    const isTram = ((selectedVehicle && (String(selectedVehicle.type) === 'tram' || String(selectedVehicle.type) === 'TRAM')) ||
                   (course.vehicleType === 'tram' || course.vehicleType === 'TRAM' || course.type === 'tram') ||
                   (/^\d+$/.test(rId) && parseInt(rId, 10) < 15) ||
                   /^T\d+$/.test(rId));

    // Trams should always have all courses shown (first and last courses are standard scheduled runs)
    if (isTram) {
      return false;
    }

    if (rId.includes('ZAJ') || rId.includes('DEP') || rId === '92' || rId === '98') {
      return true;
    }
    
    // Only treat a trip as an access/depot trip if it's the first or last trip in the brigade.
    // Middle trips are regular passenger runs, even if they start/end at a depot stop.
    if (idx !== undefined && total !== undefined) {
      if (idx !== 0 && idx !== total - 1) {
        return false;
      }
    }

    // Check stops
    if (course.stops && course.stops.length > 0) {
      const firstStopId = String(course.stops[0].id || course.stops[0].stopId || '');
      const lastStopId = String(course.stops[course.stops.length - 1].id || course.stops[course.stops.length - 1].stopId || '');
      if (hiddenStops.includes(firstStopId) || hiddenStops.includes(lastStopId)) {
        return true;
      }
      
      const firstStopName = String(course.stops[0].name || '').toUpperCase();
      const lastStopName = String(course.stops[course.stops.length - 1].name || '').toUpperCase();
      if (firstStopName.includes('ZAJEZDNIA') || firstStopName.includes('BAZA') ||
          lastStopName.includes('ZAJEZDNIA') || lastStopName.includes('BAZA')) {
        return true;
      }
    }
    
    const sStop = String(course.startStop || '').toUpperCase();
    const eStop = String(course.endStop || '').toUpperCase();
    if (sStop.includes('ZAJEZDNIA') || sStop.includes('BAZA') ||
        eStop.includes('ZAJEZDNIA') || eStop.includes('BAZA')) {
      return true;
    }
    
    return false;
  }, [hiddenStops]);

  const brigadeSchedule = useMemo(() => {
    return rawBrigadeSchedule
      .filter((course: any, idx: number) => {
        if (showAccessTrips) return true;
        return !isAccessTrip(course, idx, rawBrigadeSchedule.length);
      })
      .map((course: any) => {
        const cleanStops = (course.stops || []).filter((stop: any) => {
          const idStr = String(stop.id || stop.stopId || '').trim();
          return !hiddenStops.includes(idStr);
        });
        return { ...course, stops: cleanStops };
      });
  }, [rawBrigadeSchedule, showAccessTrips, hiddenStops, isAccessTrip]);
  const [loadingBrigadeSchedule, setLoadingBrigadeSchedule] = useState<boolean>(false);
  const [selectedBrigadeDate, setSelectedBrigadeDate] = useState<string>(() => {
    const d = getLocalTime();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });
  const [panelHeight, setPanelHeight] = useState<number>(250);
  const [isDraggingState, setIsDraggingState] = useState<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const startYRef = useRef<number>(0);
  const startHeightRef = useRef<number>(0);
  const [scrolledStopId, setScrolledStopId] = useState<string | null>(null);
  const userClickedStopRef = useRef<boolean>(false);
  const lastScrolledStopIdRef = useRef<string | null>(null);

  // Automatically clear scrolledStopId when selectedStop is unselected
  useEffect(() => {
    if (!selectedStop) {
      setScrolledStopId(null);
    }
  }, [selectedStop]);

  // User manual scrolling/interaction flags to avoid unsolicited programmatic scrolls
  const isUserInteractingWithStopsSeqRef = useRef<boolean>(false);
  const stopsSeqInteractionTimerRef = useRef<any>(null);
  const isUserInteractingWithBrigadeRef = useRef<boolean>(false);
  const brigadeInteractionTimerRef = useRef<any>(null);

  const handleStopsSeqInteraction = () => {
    isUserInteractingWithStopsSeqRef.current = true;
    if (stopsSeqInteractionTimerRef.current) {
      clearTimeout(stopsSeqInteractionTimerRef.current);
    }
    stopsSeqInteractionTimerRef.current = setTimeout(() => {
      isUserInteractingWithStopsSeqRef.current = false;
    }, 4000);
  };

  const handleBrigadeInteraction = () => {
    if (isScrollingToCourseRef.current) return;
    isUserInteractingWithBrigadeRef.current = true;
    if (brigadeInteractionTimerRef.current) {
      clearTimeout(brigadeInteractionTimerRef.current);
    }
    brigadeInteractionTimerRef.current = setTimeout(() => {
      isUserInteractingWithBrigadeRef.current = false;
    }, 4000);
  };

  // Auto-scroll stops list container to the highlighted stop
  useEffect(() => {
    if (scrolledStopId) {
      if (isUserInteractingWithStopsSeqRef.current) {
        return; // Bypassed because user is actively scrolling/interacting
      }
      if (userClickedStopRef.current) {
        userClickedStopRef.current = false;
        lastScrolledStopIdRef.current = scrolledStopId;
        return;
      }
      if (lastScrolledStopIdRef.current === scrolledStopId) {
        return;
      }
      lastScrolledStopIdRef.current = scrolledStopId;
      const containerId = selectedVehicle?.id 
        ? `stops-seq-scroll-${selectedVehicle.id}` 
        : `stops-seq-scroll-offline-course`;
      let attempts = 0;
      let timer: any;

      const performScroll = () => {
        if (isUserInteractingWithStopsSeqRef.current) {
          return;
        }
        const container = document.getElementById(containerId);
        if (!container) {
          attempts++;
          if (attempts < 15) {
            timer = setTimeout(performScroll, 100);
          }
          return;
        }

        const el = container.querySelector(`[data-stop-id="${scrolledStopId}"]`);
        if (el) {
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          if (containerRect.height > 0 && elRect.height > 0) {
            const targetScrollTop = container.scrollTop + (elRect.top - containerRect.top) - (containerRect.height / 2) + (elRect.height / 2);
            container.scrollTo({
              top: targetScrollTop,
              behavior: 'smooth'
            });
          }
        }
      };

      timer = setTimeout(performScroll, 250);
      return () => clearTimeout(timer);
    }
  }, [scrolledStopId, selectedVehicle?.id, vehicleSubPage]);
  const [currentBounds, setCurrentBounds] = useState<L.LatLngBounds | null>(null);
  const [isRouteLoading, setIsRouteLoading] = useState<boolean>(false);
  const [trackedVehicleFromStopPanel, setTrackedVehicleFromStopPanel] = useState<Vehicle | null>(null);

  useEffect(() => {
    if (!selectedStop) {
      setTrackedVehicleFromStopPanel(null);
    }
  }, [selectedStop?.id]);

  const [isActiveCourseInView, setIsActiveCourseInView] = useState<boolean>(false);
  const [activeCourseScrollDirection, setActiveCourseScrollDirection] = useState<'up' | 'down'>('down');
  const [expandedOfflineDepId, setExpandedOfflineDepId] = useState<string | null>(null);
  const [loadingOfflineCourseId, setLoadingOfflineCourseId] = useState<string | null>(null);
  const departureClickTimeoutRef = useRef<any>(null);
  const stopPanelClickTimerRef = useRef<{ id: string; time: number } | null>(null);

  const handleShowCourse = async (dep: any, depId: string, overrideDate?: string) => {
    const useDate = overrideDate || selectedBrigadeDate;
    if (overrideDate) {
      setSelectedBrigadeDate(overrideDate);
    }
    setLoadingOfflineCourseId(depId);
    try {
      const rawLineId = String(dep.lineId || dep.routeId || dep.routeShortName || dep.line || '').trim().toUpperCase();
      const rawBrigade = dep.brigade || dep.vehicleService || '01';
      const cleanBrigade = rawBrigade.includes('-') ? rawBrigade.split('-')[1] : rawBrigade;

      // Check if this line/departure belongs to a custom route or custom stop
      let matchCustomRoute = Object.values(customRoutes || {}).find(
        (r: any) => r && ((r.lineId || '').trim().toUpperCase() === rawLineId || r.id === rawLineId)
      );

      if (!matchCustomRoute && selectedStop) {
        matchCustomRoute = Object.values(customRoutes || {}).find(
          (r: any) => r && (
            (r.stopIds && r.stopIds.includes(selectedStop.id)) ||
            (r.returnStopIds && r.returnStopIds.includes(selectedStop.id))
          )
        );
      }

      const isCustom = dep.isDummy || dep.isCustom || !!matchCustomRoute || (selectedStop && ((selectedStop as any).isCustomDummy || (customStops && customStops[selectedStop.id])));

      if (isCustom) {
        let routeStopsIds: string[] = [];
        let headsign = dep.headsign || dep.direction || dep.stopHeadsign || 'Kierunek';

        if (matchCustomRoute) {
          const forwardIds = matchCustomRoute.stopIds || [];
          const returnIds = matchCustomRoute.returnStopIds || [];

          const forwardDestId = forwardIds[forwardIds.length - 1];
          const returnDestId = returnIds[returnIds.length - 1];

          const forwardDestObj = forwardDestId ? getStopObject(forwardDestId, stops, customStops) : null;
          const returnDestObj = returnDestId ? getStopObject(returnDestId, stops, customStops) : null;

          const forwardHeadsign = (forwardDestObj?.name || '').trim().toLowerCase();
          const returnHeadsign = (returnDestObj?.name || '').trim().toLowerCase();

          const depHeadsign = String(dep.headsign || dep.direction || dep.stopHeadsign || '').trim().toLowerCase();

          if (dep.isReturn === true && returnIds.length > 0) {
            routeStopsIds = returnIds;
          } else if (dep.isReturn === false && forwardIds.length > 0) {
            routeStopsIds = forwardIds;
          } else if (depHeadsign && returnHeadsign && depHeadsign.includes(returnHeadsign) && returnIds.length > 0) {
            routeStopsIds = returnIds;
          } else if (depHeadsign && forwardHeadsign && depHeadsign.includes(forwardHeadsign) && forwardIds.length > 0) {
            routeStopsIds = forwardIds;
          } else if (selectedStop && forwardIds[0] === selectedStop.id && forwardIds.length > 0) {
            routeStopsIds = forwardIds;
          } else if (selectedStop && returnIds[0] === selectedStop.id && returnIds.length > 0) {
            routeStopsIds = returnIds;
          } else if (selectedStop && forwardIds.includes(selectedStop.id) && forwardIds.length > 0) {
            routeStopsIds = forwardIds;
          } else if (selectedStop && returnIds.includes(selectedStop.id) && returnIds.length > 0) {
            routeStopsIds = returnIds;
          } else if (forwardIds.length > 0) {
            routeStopsIds = forwardIds;
          } else {
            routeStopsIds = returnIds;
          }
        }

        if (routeStopsIds.length === 0) {
          routeStopsIds = Object.values(customStops || {})
            .filter((st: any) => st && (
              (st.lines || []).some((l: string) => l.trim().toUpperCase() === rawLineId) ||
              (st.departures || []).some((d: any) => d.lineId && d.lineId.trim().toUpperCase() === rawLineId)
            ))
            .map((st: any) => st.id);
        }

        if (routeStopsIds.length > 0) {
          const useDate = overrideDate || selectedBrigadeDate;
          const dObj = new Date(useDate || Date.now());
          const dDayNum = isNaN(dObj.getTime()) ? new Date().getDay() : dObj.getDay();
          const currentDayType = dDayNum === 0 ? 'sunday' : dDayNum === 6 ? 'saturday' : 'weekday';
          const targetDayType = dep.dayType && dep.dayType !== 'all' ? dep.dayType : currentDayType;

          const ctrl = dummyBrigadeControls?.[`${rawLineId}_${cleanBrigade}`] || dummyBrigadeControls?.[rawLineId] || Object.values(dummyBrigadeControls || {}).find((c: any) => c.lineId === rawLineId) || {};
          const daySched = ctrl.schedules?.[targetDayType] || {};

          const travelMin = Number(daySched.travelTimeMinutes ?? ctrl.travelTimeMinutes) >= 0 ? Number(daySched.travelTimeMinutes ?? ctrl.travelTimeMinutes) : 5;
          const travelSec = Number(daySched.travelTimeSeconds ?? ctrl.travelTimeSeconds) >= 0 ? Number(daySched.travelTimeSeconds ?? ctrl.travelTimeSeconds) : 0;
          const legSec = Math.max(10, travelMin * 60 + travelSec);

          const baseTimeStr = dep.scheduledTime || dep.departureTime || dep.theoreticalTime || '08:00';
          const timeParts = String(baseTimeStr).split(':').map(Number);
          const baseH = isNaN(timeParts[0]) ? 8 : timeParts[0];
          const baseM = isNaN(timeParts[1]) ? 0 : timeParts[1];
          const baseTotalMin = baseH * 60 + baseM;

          let baseStopIdx = 0;
          if (selectedStop) {
            const sIdx = routeStopsIds.indexOf(selectedStop.id);
            if (sIdx !== -1) baseStopIdx = sIdx;
          }

          const courseStops: any[] = [];
          routeStopsIds.forEach((sId, idx) => {
            const stObj = getStopObject(sId, stops, customStops);
            if (!stObj) return;

            const diffSec = (idx - baseStopIdx) * legSec;
            const stopTotMin = baseTotalMin + Math.round(diffSec / 60);
            const stopH = (Math.floor(stopTotMin / 60) % 24 + 24) % 24;
            const stopM = (stopTotMin % 60 + 60) % 60;
            const formattedTime = `${String(stopH).padStart(2, '0')}:${String(stopM).padStart(2, '0')}`;

            courseStops.push({
              id: stObj.id,
              name: stObj.name,
              lat: stObj.lat,
              lng: stObj.lng,
              stopCode: stObj.stopCode || '',
              time: formattedTime,
              departureTime: formattedTime,
              arrivalTime: formattedTime,
              timeMinutes: Math.round(diffSec / 60),
              onDemand: stObj.onDemand || false
            });
          });

          const destStopObj = courseStops[courseStops.length - 1];
          if (destStopObj && destStopObj.name) {
            headsign = destStopObj.name;
          }

          const customCourse = {
            tripId: dep.tripId || `dummy_trip_${rawLineId}_${depId}`,
            routeId: rawLineId,
            routeShortName: rawLineId,
            lineId: rawLineId,
            brigade: cleanBrigade,
            headsign: headsign,
            endStop: headsign,
            direction: headsign,
            startTime: courseStops[0]?.departureTime || baseTimeStr,
            endTime: courseStops[courseStops.length - 1]?.departureTime || baseTimeStr,
            type: (Number(rawLineId) < 15 || ['60', '63'].includes(rawLineId)) ? 'tram' : 'bus',
            stops: courseStops
          };

          setBrigadeSchedule([customCourse]);
          setSelectedCourse(customCourse);
          setIsManualCourseSelected(true);
          setVehicleSubPage('course_stops');
          stopBeforeCourseRef.current = selectedStop;
          if (selectedStop?.id) {
            setScrolledStopId(selectedStop.id);
          }
          onSelectStop?.(null);
          onSelectVehicleId?.(null);

          const firstStop = courseStops[0];
          setSelectedVehicle({
            id: 'offline-course',
            lineId: rawLineId,
            brigade: cleanBrigade,
            type: customCourse.type,
            delayMinutes: 0,
            lat: firstStop?.lat || selectedStop?.lat || 0,
            lng: firstStop?.lng || selectedStop?.lng || 0,
            direction: headsign,
            isOffline: true,
            tripId: customCourse.tripId,
            startTime: customCourse.startTime,
            scheduledTime: customCourse.startTime
          } as any);

          setFollowing(false);

          if (mapRef.current && courseStops.length > 0) {
            const latLngs = courseStops.map(s => [s.lat, s.lng] as [number, number]);
            if (typeof window !== 'undefined' && (window as any).L) {
              const L = (window as any).L;
              mapRef.current.fitBounds(L.latLngBounds(latLngs), {
                paddingTopLeft: [40, 40],
                paddingBottomRight: [40, panelHeight + 40]
              } as any);
            }
          }
          return;
        }
      }

      const res = await fetch(`/api/brigade-schedule?routeId=${encodeURIComponent(dep.lineId)}&brigade=${encodeURIComponent(cleanBrigade)}&date=${useDate}&tripId=${encodeURIComponent(dep.tripId || '')}`);
      if (!res.ok) throw new Error('Failed to fetch brigade schedule');
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) throw new Error('Invalid schedule response format');
      const data = await res.json();
      if (data.success && data.schedule && data.schedule.length > 0) {
        const schedule = (data.schedule || []).map((c: any, cIdx: number) => {
          const rawId = c.tripId ? String(c.tripId).trim() : '';
          const validId = (rawId && rawId !== 'undefined' && rawId !== 'null') ? rawId : `course_${c.startTime || '0000'}_${c.endTime || '0000'}_${cIdx}`;
          return {
            ...c,
            tripId: validId
          };
        });
        setBrigadeSchedule(schedule);
        
        let course = findMatchingCourse(schedule, dep, selectedStop);

        if (course) {
          const formattedLine = formatLineName(course.routeId || course.routeShortName || dep.lineId);
          course = {
            ...course,
            routeId: formattedLine,
            lineId: formattedLine
          };
          setSelectedCourse(course);
          setIsManualCourseSelected(true);
          setVehicleSubPage('course_stops');
          stopBeforeCourseRef.current = selectedStop;
          if (selectedStop?.id) {
            setScrolledStopId(selectedStop.id);
          }
          onSelectStop?.(null); // Close stop panel
          onSelectVehicleId?.(null); // Clear selected vehicle ID to prevent map updates from overriding offline view
          
          const firstStop = course.stops?.[0];
          const resolvedType = course.type || dep.type || 'bus';
          setSelectedVehicle({
            id: 'offline-course',
            lineId: formattedLine,
            brigade: course.brigade || dep.vehicleService || '04',
            type: resolvedType,
            delayMinutes: 0,
            lat: firstStop?.lat || selectedStop?.lat || 0,
            lng: firstStop?.lng || selectedStop?.lng || 0,
            direction: course.headsign || course.endStop || dep.direction,
            isOffline: true,
            tripId: course.tripId,
            startTime: course.startTime || dep.scheduledTime || '08:00',
            scheduledTime: dep.scheduledTime || course.startTime || '08:00'
          } as any);

          setFollowing(false);

          if (mapRef.current && course.stops && course.stops.length > 0) {
            const latLngs = course.stops.map((s: any) => [s.lat, s.lng] as [number, number]);
            if (typeof window !== 'undefined' && (window as any).L) {
              const L = (window as any).L;
              mapRef.current.fitBounds(L.latLngBounds(latLngs), {
                paddingTopLeft: [40, 40],
                paddingBottomRight: [40, panelHeight + 40]
              } as any);
            }
          } else if (mapRef.current && selectedStop && selectedStop.lat && selectedStop.lng) {
            const currentZoom = mapRef.current.getZoom();
            const offsetCoords = getOffsetLatLng(selectedStop.lat, selectedStop.lng, panelHeight / 2, currentZoom);
            safeFlyTo(offsetCoords, currentZoom);
          }
        }
      }
    } catch (err) {
      console.error('Error in handleShowCourse:', err);
    } finally {
      setLoadingOfflineCourseId(null);
    }
  };

  const showTimetableCourseOnMap = async (dep: any) => {
    const lineId = dep.routeShortName || dep.routeId;
    const resolvedType = dep.type || 'bus';
    const mappedDep = {
      lineId: lineId,
      tripId: dep.tripId,
      brigade: dep.brigade,
      type: resolvedType,
      scheduledTime: dep.departureTime || dep.arrivalTime || '08:00',
      direction: dep.stopHeadsign || 'Kierunek'
    };
    
    let targetDate = selectedBrigadeDate;
    if (stopPanelTab === 'timetable') {
      targetDate = getTimetableDateForSubTab(timetableSubTab);
    }
    
    await handleShowCourse(mappedDep, `timetable-${dep.tripId}`, targetDate);
  };

  const handleShowVehicleWithSpecificCourse = async (dep: any, vehicle: any) => {
    bypassManualCourseResetRef.current = true;
    onSelectVehicleId?.(vehicle.id);
    setSelectedVehicle(vehicle);
    onSelectStop?.(null); // Close stop panel
    
    if (selectedStop?.id) {
      setScrolledStopId(selectedStop.id);
    }

    if (mapRef.current && selectedStop && selectedStop.lat && selectedStop.lng) {
      setFollowing(false);
      const currentZoom = mapRef.current.getZoom();
      const offsetCoords = getOffsetLatLng(selectedStop.lat, selectedStop.lng, panelHeight / 2, currentZoom);
      safeFlyTo(offsetCoords, currentZoom);
    } else if (mapRef.current) {
      setFollowing(true);
      const currentZoom = mapRef.current.getZoom();
      const offsetCoords = getOffsetLatLng(vehicle.lat, vehicle.lng, 120, currentZoom);
      safeFlyTo(offsetCoords, currentZoom);
    } else {
      setFollowing(true);
    }

    // Force select the clicked departure's course
    setIsManualCourseSelected(true);
    isManualCourseSelectedRef.current = true;
    setLoadingBrigadeSchedule(true);
    try {
      const rawBrigade = dep.brigade || dep.vehicleService || '04';
      const cleanBrigade = rawBrigade.includes('-') ? rawBrigade.split('-')[1] : rawBrigade;
      const res = await fetch(`/api/brigade-schedule?routeId=${encodeURIComponent(dep.lineId)}&brigade=${encodeURIComponent(cleanBrigade)}&date=${selectedBrigadeDate}&tripId=${encodeURIComponent(dep.tripId || '')}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.schedule && data.schedule.length > 0) {
          const schedule = (data.schedule || []).map((c: any, cIdx: number) => {
            const rawId = c.tripId ? String(c.tripId).trim() : '';
            const validId = (rawId && rawId !== 'undefined' && rawId !== 'null') ? rawId : `course_${c.startTime || '0000'}_${c.endTime || '0000'}_${cIdx}`;
            return {
              ...c,
              tripId: validId
            };
          });
          setBrigadeSchedule(schedule);
          
          let targetCourse = findMatchingCourse(schedule, dep, selectedStop);
          if (targetCourse) {
            setSelectedCourse(targetCourse);
          }
        }
      }
    } catch (err) {
      console.error('Error in handleShowVehicleWithSpecificCourse:', err);
    } finally {
      setLoadingBrigadeSchedule(false);
    }
  };

  const lastScrolledVehicleActiveStopRef = useRef<string | null>(null);
  const brigadeScrollContainerRef = useRef<HTMLDivElement>(null);
  const brigadeScrollTopRef = useRef<number>(0);
  const isNavigatingBackRef = useRef<boolean>(false);
  const isScrollingToCourseRef = useRef<boolean>(false);
  const scrollTargetTripIdRef = useRef<string | null>(null);
  const lastScrolledRef = useRef<{
    vehicleIdOrBrigade: string;
    date: string;
    subPage: string;
    scheduleLength: number;
  } | null>(null);

  const checkActiveCourseVisibility = () => {
    if (isScrollingToCourseRef.current) return;
    const container = brigadeScrollContainerRef.current;
    if (!container) return;

    if (loadingBrigadeSchedule || brigadeSchedule.length === 0 || vehicleSubPage !== 'brigade') {
      setIsActiveCourseInView(true); // Hide the button
      return;
    }

    // Only do visibility check if today's date is selected
    const now = getLocalTime();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    if (selectedBrigadeDate !== todayStr) {
      setIsActiveCourseInView(true); // Hide floating button
      return;
    }

    // Calculate currentMinutesNow
    const currentMinutesNow = now.getHours() * 60 + now.getMinutes();

    const filteredSchedule = (() => {
      if (!brigadeSchedule) return [];
      if (!hideArrivalsAtTerminalStops) return brigadeSchedule;
      return brigadeSchedule.filter(course => {
        const head = String(course.headsign || '').toLowerCase();
        const end = String(course.endStop || '').toLowerCase();
        if (head.includes('przyjazd') || head.includes('arrival') || end.includes('przyjazd') || end.includes('arrival')) {
          return false;
        }
        return true;
      });
    })();

    const activeCourseIdx = (isManualCourseSelected && selectedCourse)
      ? filteredSchedule.findIndex(c => String(c.tripId) === String(selectedCourse.tripId))
      : getActiveCourseIndex(filteredSchedule, selectedVehicle, currentMinutesNow);

    if (activeCourseIdx === -1) {
      setIsActiveCourseInView(true);
      return;
    }

    const activeCourse = filteredSchedule[activeCourseIdx];
    const activeEl = document.getElementById(`brigade-course-${activeCourseIdx}`) || (activeCourse?.tripId ? document.getElementById(`course-${activeCourse.tripId}`) : null);
    if (!activeEl) {
      setIsActiveCourseInView(true); // Hide floating button until element exists
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();

    if (containerRect.height === 0 || activeRect.height === 0 || (activeRect.top === 0 && activeRect.bottom === 0)) {
      setIsActiveCourseInView(true); // Hide floating button until laid out
      return;
    }

    // Check if any part of the active course element intersects with the container
    // Add small 5px offset buffer to avoid fractional pixel / rounding issues
    const isVisible = (
      activeRect.bottom > containerRect.top + 5 &&
      activeRect.top < containerRect.bottom - 5
    );

    setIsActiveCourseInView(isVisible);

    if (!isVisible) {
      if (activeRect.top < containerRect.top) {
        setActiveCourseScrollDirection('up');
      } else {
        setActiveCourseScrollDirection('down');
      }
    }
  };

  // Auto-scroll to active course on load (only for today) or specific inspected target
  useEffect(() => {
    if (isUserInteractingWithBrigadeRef.current) {
      return; // Bypassed because user is actively scrolling/interacting
    }
    if (!loadingBrigadeSchedule && brigadeSchedule.length > 0 && selectedVehicle && vehicleSubPage === 'brigade') {
      const container = brigadeScrollContainerRef.current;
      if (!container) return;

      if (isNavigatingBackRef.current) {
        container.scrollTo({
          top: brigadeScrollTopRef.current,
          behavior: 'auto'
        });
        isNavigatingBackRef.current = false;
        scrollTargetTripIdRef.current = null;
        checkActiveCourseVisibility();
        return;
      }

      const vehicleKey = selectedVehicle.id + '-' + (selectedVehicle.brigade || '');
      
      // Check if we already scrolled for this exact view state
      if (
        !scrollTargetTripIdRef.current &&
        lastScrolledRef.current &&
        lastScrolledRef.current.vehicleIdOrBrigade === vehicleKey &&
        lastScrolledRef.current.date === selectedBrigadeDate &&
        lastScrolledRef.current.subPage === vehicleSubPage &&
        lastScrolledRef.current.scheduleLength === brigadeSchedule.length
      ) {
        return; // Skip auto-scrolling again to avoid disrupting user's manual scroll
      }

      // Record that we scrolled for this state
      lastScrolledRef.current = {
        vehicleIdOrBrigade: vehicleKey,
        date: selectedBrigadeDate,
        subPage: vehicleSubPage,
        scheduleLength: brigadeSchedule.length
      };

      const now = getLocalTime();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const todayStr = `${yyyy}-${mm}-${dd}`;
      
      const hasSpecificTarget = !!scrollTargetTripIdRef.current;
      const initialTargetTripId = scrollTargetTripIdRef.current;

      if (selectedBrigadeDate === todayStr || hasSpecificTarget) {
        let attempts = 0;
        let timer: any;

        const tryScroll = () => {
          const container = brigadeScrollContainerRef.current;
          if (!container) return;

          const filteredSchedule = (() => {
            if (!brigadeSchedule) return [];
            if (!hideArrivalsAtTerminalStops) return brigadeSchedule;
            return brigadeSchedule.filter(course => {
              const head = String(course.headsign || '').toLowerCase();
              const end = String(course.endStop || '').toLowerCase();
              if (head.includes('przyjazd') || head.includes('arrival') || end.includes('przyjazd') || end.includes('arrival')) {
                return false;
              }
              return true;
            });
          })();

          const currentMinutesNow = now.getHours() * 60 + now.getMinutes();
          let targetIdx = -1;

          if (initialTargetTripId) {
            targetIdx = filteredSchedule.findIndex(c => String(c.tripId) === String(initialTargetTripId));
          }
          if (targetIdx === -1) {
            targetIdx = getActiveCourseIndex(filteredSchedule, selectedVehicle, currentMinutesNow);
          }

          if (targetIdx !== -1) {
            const targetCourse = filteredSchedule[targetIdx];
            const el = document.getElementById(`brigade-course-${targetIdx}`) || (targetCourse?.tripId ? document.getElementById(`course-${targetCourse.tripId}`) : null);
            if (el) {
              const containerRect = container.getBoundingClientRect();
              const elRect = el.getBoundingClientRect();
              
              if (containerRect.height > 0 && elRect.height > 0) {
                const targetScrollTop = container.scrollTop + (elRect.top - containerRect.top) - (containerRect.height / 2) + (elRect.height / 2);
                container.scrollTo({
                  top: targetScrollTop,
                  behavior: 'auto'
                });
                
                // Recalculate visibility immediately
                const isVisible = (
                  elRect.bottom > containerRect.top + 5 &&
                  elRect.top < containerRect.bottom - 5
                );
                setIsActiveCourseInView(isVisible);
                scrollTargetTripIdRef.current = null; // Clear on successful scroll
                return; // Success!
              }
            }
          }

          attempts++;
          if (attempts < 15) {
            timer = setTimeout(tryScroll, 100);
          } else {
            scrollTargetTripIdRef.current = null; // Clear if we exhausted attempts
            // Fallback: trigger visibility check anyway
            checkActiveCourseVisibility();
          }
        };

        timer = setTimeout(tryScroll, 350);
        return () => clearTimeout(timer);
      } else {
        // If not today, default scroll to the top and hide the floating button
        setIsActiveCourseInView(true);
        const container = brigadeScrollContainerRef.current;
        if (container) {
          container.scrollTo({ top: 0, behavior: 'auto' });
        }
      }
    }
  }, [loadingBrigadeSchedule, brigadeSchedule, selectedVehicle?.id, selectedVehicle?.brigade, vehicleSubPage, selectedBrigadeDate]);

  useEffect(() => {
    let attempts = 0;
    let timer: any;

    const runCheck = () => {
      checkActiveCourseVisibility();
      attempts++;
      if (attempts < 5) {
        timer = setTimeout(runCheck, 150);
      }
    };

    timer = setTimeout(runCheck, 200);
    return () => clearTimeout(timer);
  }, [brigadeSchedule, selectedVehicle, vehicleSubPage, loadingBrigadeSchedule, selectedBrigadeDate]);

  // State for simulated course driving
  const [courseSimulatingTripId, setCourseSimulatingTripId] = useState<string | null>(null);
  const [courseSimulatedProgress, setCourseSimulatedProgress] = useState<number>(0);
  const [courseSimulatedLatLng, setCourseSimulatedLatLng] = useState<[number, number] | null>(null);
  const [courseSimulatedSpeed, setCourseSimulatedSpeed] = useState<number>(0);
  const [courseSimulatedCurrentStop, setCourseSimulatedCurrentStop] = useState<string>('');

  const simulatedMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!courseSimulatingTripId || !selectedCourse || !selectedCourse.stops || selectedCourse.stops.length === 0) {
      if (simulatedMarkerRef.current && mapRef.current) {
        mapRef.current.removeLayer(simulatedMarkerRef.current);
        simulatedMarkerRef.current = null;
      }
      setCourseSimulatedLatLng(null);
      return;
    }

    const parseTimeToMin = (timeStr: string) => {
      if (!timeStr) return 0;
      const parts = timeStr.trim().substring(0, 5).split(':');
      const h = Number(parts[0] || 0);
      const m = Number(parts[1] || 0);
      return h * 60 + m;
    };

    let progress = 0;
    
    const localNow = getLocalTime();
    const year = localNow.getFullYear();
    const month = String(localNow.getMonth() + 1).padStart(2, '0');
    const day = String(localNow.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;
    
    const isToday = selectedBrigadeDate === todayStr;

    if (isToday && selectedCourse.stops && selectedCourse.stops.length > 0) {
      const currentMin = localNow.getHours() * 60 + localNow.getMinutes();
      const firstStop = selectedCourse.stops[0];
      const lastStop = selectedCourse.stops[selectedCourse.stops.length - 1];
      const startMin = parseTimeToMin(firstStop.departureTime || firstStop.arrivalTime);
      const endMin = parseTimeToMin(lastStop.departureTime || lastStop.arrivalTime);

      if (currentMin >= startMin && currentMin <= endMin) {
        let found = false;
        for (let i = 0; i < selectedCourse.stops.length - 1; i++) {
          const stop1 = selectedCourse.stops[i];
          const stop2 = selectedCourse.stops[i + 1];
          const t1 = parseTimeToMin(stop1.departureTime || stop1.arrivalTime);
          const t2 = parseTimeToMin(stop2.arrivalTime || stop2.departureTime);
          if (currentMin >= t1 && currentMin <= t2) {
            const stopRange = t2 - t1;
            const stopProgress = stopRange > 0 ? (currentMin - t1) / stopRange : 0;
            const floatIdx = i + stopProgress;
            progress = (floatIdx / (selectedCourse.stops.length - 1)) * 100;
            found = true;
            break;
          }
        }
        if (!found) {
          const totalDuration = endMin - startMin;
          if (totalDuration > 0) {
            progress = ((currentMin - startMin) / totalDuration) * 100;
          }
        }
      } else {
        progress = 0;
      }
    }

    const getPosAtProgress = (prog: number) => {
      const stops = selectedCourse.stops;
      const totalStops = stops.length;
      const floatIdx = (prog / 100) * (totalStops - 1);
      const startIdx = Math.floor(floatIdx);
      const endIdx = Math.min(totalStops - 1, startIdx + 1);
      const ratio = floatIdx - startIdx;

      const stopA = stops[startIdx];
      const stopB = stops[endIdx];
      const lat = stopA.lat + (stopB.lat - stopA.lat) * ratio;
      const lng = stopA.lng + (stopB.lng - stopA.lng) * ratio;
      return { lat, lng, currentStopName: stopB.name };
    };

    const initialPos = getPosAtProgress(progress);
    setCourseSimulatedLatLng([initialPos.lat, initialPos.lng]);
    setCourseSimulatedCurrentStop(initialPos.currentStopName);
    setCourseSimulatedSpeed(42);
    setCourseSimulatedProgress(progress);

    const interval = setInterval(() => {
      progress += 1.5;
      if (progress >= 100) {
        progress = 0;
      }
      setCourseSimulatedProgress(progress);

      const stops = selectedCourse.stops;
      const totalStops = stops.length;
      const floatIdx = (progress / 100) * (totalStops - 1);
      const startIdx = Math.floor(floatIdx);
      const endIdx = Math.min(totalStops - 1, startIdx + 1);
      const ratio = floatIdx - startIdx;

      const stopA = stops[startIdx];
      const stopB = stops[endIdx];
      const lat = stopA.lat + (stopB.lat - stopA.lat) * ratio;
      const lng = stopA.lng + (stopB.lng - stopA.lng) * ratio;
      const currentPos: [number, number] = [lat, lng];

      const simSpeed = Math.round(35 + Math.random() * 15);
      setCourseSimulatedLatLng(currentPos);
      setCourseSimulatedCurrentStop(stopB.name);
      setCourseSimulatedSpeed(simSpeed);

      // Reactively update selectedVehicle's coordinates so all other components read the simulated position correctly
      setSelectedVehicle(prev => {
        if (!prev || prev.id !== 'offline-course') return prev;
        return {
          ...prev,
          lat,
          lng,
          speed: simSpeed
        };
      });

      if (mapRef.current) {
        if (vehicleSubPage === 'course_stops') {
          if (simulatedMarkerRef.current && mapRef.current) {
            try {
              mapRef.current.removeLayer(simulatedMarkerRef.current);
            } catch (e) {}
            simulatedMarkerRef.current = null;
          }
        } else {
          const lineCol = getCustomLineColor(selectedCourse.routeShortName || selectedCourse.routeId) || LINES[selectedCourse.routeShortName]?.color || (selectedCourse.type === 'tram' ? '#F7941F' : '#bd202e');
          const pulseHtml = `
            <div class="relative flex items-center justify-center">
              <div class="absolute w-8 h-8 rounded-full opacity-30 animate-ping" style="background-color: ${lineCol}"></div>
              <div class="relative w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-lg" style="background-color: ${lineCol}">
                <span class="text-[9px] font-black text-white font-mono">${selectedCourse.routeShortName || selectedCourse.routeId || '124'}</span>
              </div>
            </div>
          `;
          const simIcon = L.divIcon({
            html: pulseHtml,
            className: 'custom-sim-marker',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          });

          if (simulatedMarkerRef.current && (simulatedMarkerRef.current as any)._map && (simulatedMarkerRef.current as any)._icon) {
            try {
              simulatedMarkerRef.current.setLatLng(currentPos);
            } catch (e) {
              console.warn("Failed to update simulatedMarker position:", e);
            }
          } else {
            if (simulatedMarkerRef.current) {
              try {
                simulatedMarkerRef.current.remove();
              } catch (e) {}
            }
            if (mapRef.current) {
              simulatedMarkerRef.current = L.marker(currentPos, { icon: simIcon, zIndexOffset: 9999 })
                .addTo(mapRef.current);
            }
          }
        }
      }
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [courseSimulatingTripId, selectedCourse?.tripId, vehicleSubPage, selectedBrigadeDate]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('a') || target.closest('input') || target.closest('[role="button"]')) {
      return;
    }
    isDraggingRef.current = true;
    setIsDraggingState(true);
    startYRef.current = e.clientY;
    startHeightRef.current = panelHeight;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const deltaY = startYRef.current - e.clientY;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const topGap = isMobile ? 80 : 60;
    const maxHeight = typeof window !== 'undefined' ? Math.min(650, window.innerHeight - topGap) : 550;
    const newHeight = Math.max(160, Math.min(maxHeight, startHeightRef.current + deltaY));
    setPanelHeight(newHeight);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      setIsDraggingState(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (err) {}
    }
  };

  // Keep panel height within bounds of the window height on resize (especially on mobile)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const isMobile = window.innerWidth < 768;
      const topGap = isMobile ? 80 : 60;
      const maxH = Math.min(650, window.innerHeight - topGap);
      setPanelHeight(prev => {
        if (prev > maxH) {
          return Math.max(160, maxH);
        }
        return prev;
      });
    };
    window.addEventListener('resize', handleResize);
    handleResize(); // run immediately
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);
  
  const lastSelectedVehicleIdRef = useRef<string | null>(null);

  // Synchronize selectedVehicle with selectedVehicleId prop
  useEffect(() => {
    if (selectedVehicleId) {
      const match = effectiveVehicles.find(v => v.id === selectedVehicleId || String(v.id) === String(selectedVehicleId)) ||
                    vehicles.find(v => v.id === selectedVehicleId || String(v.id) === String(selectedVehicleId));
      if (match) {
        setSelectedVehicle(match);
      }
      if (selectedVehicleId !== lastSelectedVehicleIdRef.current) {
        lastSelectedVehicleIdRef.current = selectedVehicleId;
        onSelectStop?.(null); // Close stop panel ONCE on new vehicle selection
        setVehicleSubPage('route');
        if (bypassManualCourseResetRef.current) {
          bypassManualCourseResetRef.current = false;
        } else {
          setIsManualCourseSelected(false);
        }
        const isOfflineNoGps = Boolean(
          match && (
            match.isOffline ||
            (match as any).isNoGps ||
            (match as any).isGpsOffline ||
            match.id === 'offline-course' ||
            match.direction === 'Pojazd nie nadaje GPS w tym momencie'
          )
        );
        const isDummy = Boolean(
          match && (
            match.isDummy ||
            match.isSimulated ||
            String(match.id || '').startsWith('dummy') ||
            String(match.id || '').startsWith('sim_')
          )
        );

        if (isOfflineNoGps && !isDummy) {
          setFollowing(false);
        } else {
          setFollowing(true);
        }
        setScrolledStopId(null);
        if (mapRef.current && match && match.lat && match.lng && (!isOfflineNoGps || isDummy)) {
          const currentZoom = Math.max(mapRef.current.getZoom(), 15);
          const offsetCoords = getOffsetLatLng(match.lat, match.lng, panelHeight / 2, currentZoom);
          safeSetView(offsetCoords, currentZoom, { animate: true });
        }
        const currentRouteId = match?.lineId || selectedVehicle?.lineId || selectedLineId;
        const hasCachedShape = Boolean(currentRouteId && (cachedRealShapesRef.current[currentRouteId] || GLOBAL_REAL_SHAPES_CACHE[currentRouteId]));
        if (disableRouteLoadingBuffer || hasCachedShape) {
          setIsRouteLoading(false);
        } else {
          setIsRouteLoading(true);
          const timer = setTimeout(() => {
            setIsRouteLoading(false);
          }, 300);
          return () => clearTimeout(timer);
        }
      }
    } else {
      lastSelectedVehicleIdRef.current = null;
      setIsRouteLoading(false);
      if (selectedVehicle?.id !== 'offline-course') {
        setSelectedVehicle(null);
        setScrolledStopId(null);
      }
    }
  }, [selectedVehicleId, effectiveVehicles, selectedVehicle?.id, language, onSelectStop, disableRouteLoadingBuffer]);

  // If a stop is selected, clear the offline vehicle course
  useEffect(() => {
    if (selectedStop) {
      if (selectedVehicle?.id === 'offline-course') {
        setSelectedVehicle(null);
      }
    }
  }, [selectedStop?.id, selectedVehicle?.id]);

  // Follow selected vehicle as it moves (teleport / flight)
  useEffect(() => {
    if (!selectedVehicle || !mapRef.current || !isFollowingRef.current || userPannedAwayRef.current || scrolledStopId) return;
    
    const isOfflineNoGps = Boolean(
      selectedVehicle.isOffline ||
      (selectedVehicle as any).isNoGps ||
      (selectedVehicle as any).isGpsOffline ||
      selectedVehicle.id === 'offline-course' ||
      selectedVehicle.direction === 'Pojazd nie nadaje GPS w tym momencie'
    );
    const isDummy = Boolean(
      selectedVehicle.isDummy ||
      selectedVehicle.isSimulated ||
      String(selectedVehicle.id || '').startsWith('dummy') ||
      String(selectedVehicle.id || '').startsWith('sim_')
    );
    if (isOfflineNoGps && !isDummy) return;

    // Find the latest position of this vehicle in the updated vehicles list
    const currentVehicleData = effectiveVehicles.find(v => v.id === selectedVehicle.id) || selectedVehicle;
    if (currentVehicleData && currentVehicleData.lat && currentVehicleData.lng) {
      const currentZoom = mapRef.current.getZoom();
      const offsetCoords = getOffsetLatLng(currentVehicleData.lat, currentVehicleData.lng, panelHeight / 2, currentZoom);
      safeSetView(offsetCoords, currentZoom);
    }
  }, [effectiveVehicles, selectedVehicle, panelHeight, scrolledStopId]);

  // Follow tracked vehicle from stop panel as it moves
  useEffect(() => {
    if (!trackedVehicleFromStopPanel || !mapRef.current || !isFollowingRef.current || userPannedAwayRef.current) return;

    const currentVehicleData = effectiveVehicles.find(v => v.id === trackedVehicleFromStopPanel.id);
    if (currentVehicleData) {
      const currentZoom = mapRef.current.getZoom();
      const offsetCoords = getOffsetLatLng(currentVehicleData.lat, currentVehicleData.lng, panelHeight / 2, currentZoom);
      safeSetView(offsetCoords, currentZoom);
    }
  }, [effectiveVehicles, trackedVehicleFromStopPanel, panelHeight]);



  // Fetch Brigade Schedule
  useEffect(() => {
    brigadeScrollTopRef.current = 0;
    isNavigatingBackRef.current = false;
    if (!selectedVehicle) {
      setBrigadeSchedule([]);
      setSelectedCourse(null);
      return;
    }
    if ((selectedVehicle as any).isOffline) {
      return;
    }
    
    let lineId = selectedVehicle.lineId || selectedVehicle.routeId || '';
    let brigade = selectedVehicle.brigade || '';
    if ((!lineId || lineId === 'brak' || lineId === '-') && brigade) {
      if (brigade.includes('-')) {
        const pts = brigade.split('-');
        lineId = pts[0];
        brigade = pts[1];
      } else if (selectedVehicle.routeId) {
        lineId = selectedVehicle.routeId;
      }
    }
    if (!brigade) brigade = '04'; // fallback

    // Handle dummy simulated vehicles
    if (selectedVehicle.isDummy) {
      setLoadingBrigadeSchedule(true);
      try {
        const cleanBrigade = brigade && brigade !== '-' ? brigade : '';
        
        // Find matching brigade control in dummyBrigadeControls
        let matchedCtrl: any = null;
        if (dummyBrigadeControls) {
          matchedCtrl = Object.values(dummyBrigadeControls).find((c: any) => {
            const cLine = (c.lineId || '').toUpperCase();
            const cBrig = (c.brigadeId || '').toUpperCase();
            return cLine === String(lineId).toUpperCase() && (cleanBrigade ? cBrig === String(cleanBrigade).toUpperCase() : true);
          });
        }

        const assignedDepIds = matchedCtrl?.assignedDepartures || matchedCtrl?.activeDepartures || [];
        const dummyScheduleCourses: any[] = [];

        const now = getLocalTime();
        const currentDayOfWeek = now.getDay();
        const todayDayType = currentDayOfWeek === 0 ? 'sunday' : (currentDayOfWeek === 6 ? 'saturday' : 'weekday');

        // Find matching custom route
        const route = Object.values(customRoutes || {}).find(
          (r: any) => r && (String(r.lineId || '').toUpperCase() === String(lineId).toUpperCase() || String(r.id || '').toUpperCase() === String(lineId).toUpperCase())
        );

        if (route && route.stopIds && route.stopIds.length >= 2) {
          const forwardStops = route.stopIds.map((id: string) => customStops[id]).filter((s: any) => s && s.lat && s.lng);
          const returnStopIds = (route.returnStopIds && route.returnStopIds.length >= 2) ? route.returnStopIds : [...route.stopIds].reverse();
          const returnStops = returnStopIds.map((id: string) => customStops[id]).filter((s: any) => s && s.lat && s.lng);

          const daySched = matchedCtrl?.schedules?.[todayDayType] || {};
          const travelMin = Number(daySched.travelTimeMinutes ?? matchedCtrl?.travelTimeMinutes) >= 0 ? Number(daySched.travelTimeMinutes ?? matchedCtrl?.travelTimeMinutes) : 2;
          const travelSecPart = Number(daySched.travelTimeSeconds ?? matchedCtrl?.travelTimeSeconds) >= 0 ? Number(daySched.travelTimeSeconds ?? matchedCtrl?.travelTimeSeconds) : 25;
          const travelSec = Math.max(1, travelMin * 60 + travelSecPart);

          const forwardSched = computeRouteTripSchedule(forwardStops, route, travelSec, false);
          const returnSched = computeRouteTripSchedule(returnStops, route, travelSec, true);

          // Find departures for this brigade
          const matchedDepartures: { dep: any; stop: any }[] = [];
          Object.values(customStops || {}).forEach((st: any) => {
            (st.departures || []).forEach((d: any) => {
              if (!d || !d.departureTime) return;
              if (String(d.lineId || '').toUpperCase() !== String(lineId).toUpperCase()) return;

              const isAssigned = assignedDepIds.includes(d.id) || assignedDepIds.includes(d.departureTime) || (cleanBrigade && d.brigade && String(d.brigade).toUpperCase() === String(cleanBrigade).toUpperCase());
              const dayMatch = !d.dayType || d.dayType === 'all' || d.dayType === todayDayType;

              if (isAssigned && dayMatch) {
                matchedDepartures.push({ dep: d, stop: st });
              }
            });
          });

          const groupedTrips = groupDeparturesIntoTrips(matchedDepartures, forwardStops, returnStops, route, 125);

          groupedTrips.forEach(trip => {
            const courseStops: any[] = trip.activeStops.map((st: any, idx: number) => {
              let timeStr = '';
              let arrStr = '';
              if (trip.stopDepartures[st.id]) {
                timeStr = trip.stopDepartures[st.id].timeStr;
                arrStr = trip.stopDepartures[st.id].timeStr;
              } else {
                const arrSec = trip.originDepSec + (trip.activeSched.stopsTimeline[idx]?.arrival || 0);
                const depStopSec = trip.originDepSec + (trip.activeSched.stopsTimeline[idx]?.departure || 0);
                timeStr = formatSecToHHMM(depStopSec);
                arrStr = formatSecToHHMM(arrSec);
              }
              return {
                id: st.id,
                name: st.name,
                lat: st.lat,
                lng: st.lng,
                stopCode: st.stopCode || '',
                time: timeStr,
                departureTime: timeStr,
                arrivalTime: arrStr,
                onDemand: st.onDemand || false
              };
            });

            const headsign = trip.headsign;
            dummyScheduleCourses.push({
              tripId: trip.id || `dummy_trip_${lineId}_${trip.startTimeStr}`,
              routeId: lineId,
              routeShortName: lineId,
              lineId: lineId,
              brigade: cleanBrigade || matchedCtrl?.brigadeId || '01',
              headsign: headsign,
              endStop: headsign,
              startStop: trip.activeStops[0]?.name || 'Przystanek początkowy',
              direction: headsign,
              startTime: trip.startTimeStr,
              endTime: trip.endTimeStr,
              type: selectedVehicle.type || 'bus',
              stops: courseStops
            });
          });
        }

        if (dummyScheduleCourses.length === 0) {
          // Fallback course so dummy vehicle always has an active course schedule
          const nowParts = getLocalTime();
          const startHH = String(nowParts.getHours()).padStart(2, '0');
          const startMM = String(nowParts.getMinutes()).padStart(2, '0');
          const endHH = String((nowParts.getHours() + 1) % 24).padStart(2, '0');
          const fallbackHeadsign = selectedVehicle.direction || 'Pętla Końcowa';

          dummyScheduleCourses.push({
            tripId: `dummy_active_${lineId}_${selectedVehicle.id}`,
            routeId: lineId,
            routeShortName: lineId,
            lineId: lineId,
            brigade: cleanBrigade || matchedCtrl?.brigadeId || '01',
            headsign: fallbackHeadsign,
            endStop: fallbackHeadsign,
            direction: fallbackHeadsign,
            startTime: `${startHH}:${startMM}`,
            endTime: `${endHH}:${startMM}`,
            type: selectedVehicle.type || 'bus',
            stops: (route?.stopIds || []).map((id: string) => {
              const st = customStops[id];
              return st ? { id: st.id, name: st.name, lat: st.lat, lng: st.lng, departureTime: `${startHH}:${startMM}` } : null;
            }).filter(Boolean)
          });
        }

        setBrigadeSchedule(dummyScheduleCourses);
        if (dummyScheduleCourses.length > 0) {
          const currentMinutesNow = now.getHours() * 60 + now.getMinutes();
          const activeIdx = getActiveCourseIndex(dummyScheduleCourses, selectedVehicle, currentMinutesNow);
          const actCourse = activeIdx !== -1 ? dummyScheduleCourses[activeIdx] : dummyScheduleCourses[0];
          if (actCourse && !isManualCourseSelectedRef.current) {
            setSelectedCourse(actCourse);
          }
        }
      } catch (err) {
        console.error('Error generating dummy brigade schedule:', err);
        setBrigadeSchedule([]);
      } finally {
        setLoadingBrigadeSchedule(false);
      }
      return;
    }

    const isPrague = selectedCity === 'Praha' || 
      selectedVehicle.cityName === 'Praha' || 
      selectedVehicle.companyCode === 'PID' || 
      selectedVehicle.regionId === 'prague' || 
      String(selectedVehicle.id || '').startsWith('PRG_') ||
      String(lineId || '').toUpperCase().startsWith('PID_');

    if (isPrague) {
      const cleanLine = String(lineId).replace(/^PID_/i, '').replace(/^L/, '');
      const trip = selectedVehicle.tripId || '';
      const dir = selectedVehicle.direction || '';
      const cacheKey = `${cleanLine}_${trip}_${dir}`;

      const applyPragueData = (data: any) => {
        if (data && data.success && Array.isArray(data.stops) && data.stops.length > 0) {
          const courseStops = data.stops.map((st: any, idx: number) => {
            console.log('PRAGUE_STOP_DATA:', st);
            return {
              id: st.id || st.stopId || `prg_st_${idx}`,
              name: st.name,
              lat: st.lat,
              lng: st.lng,
              stopCode: st.stopCode || st.platformCode || '',
              zone: st.zoneId || '',
              wheelchair: st.wheelchair,
              departureTime: st.departureTime || '',
              arrivalTime: st.arrivalTime || ''
            };
          });

          const pragueCourse = {
            tripId: trip || `prg_trip_${cleanLine}`,
            routeId: lineId,
            routeShortName: cleanLine,
            lineId: lineId,
            brigade: selectedVehicle.brigade || selectedVehicle.sideNumber || 'PID',
            headsign: selectedVehicle.direction || courseStops[courseStops.length - 1]?.name || 'Trasa PID',
            endStop: selectedVehicle.direction || courseStops[courseStops.length - 1]?.name || 'Trasa PID',
            startStop: courseStops[0]?.name || 'Początek trasy',
            direction: selectedVehicle.direction || courseStops[courseStops.length - 1]?.name || '',
            startTime: courseStops[0]?.departureTime || '',
            endTime: courseStops[courseStops.length - 1]?.arrivalTime || '',
            type: selectedVehicle.type || 'tram',
            stops: courseStops,
            shapeCoords: data.path || null
          };

          setBrigadeSchedule([pragueCourse]);
          if (!isManualCourseSelectedRef.current) {
            setSelectedCourse(pragueCourse);
          }
          return true;
        }
        return false;
      };

      const cached = GLOBAL_PRAGUE_COURSE_CACHE.get(cacheKey) || GLOBAL_PRAGUE_COURSE_CACHE.get(cleanLine);
      if (cached && applyPragueData(cached)) {
        setLoadingBrigadeSchedule(false);
        return;
      }

      setLoadingBrigadeSchedule(true);
      fetch(`/api/golemio/route-shape?lineId=${encodeURIComponent(cleanLine)}&tripId=${encodeURIComponent(trip)}&direction=${encodeURIComponent(dir)}`)
        .then(async res => {
          if (!res.ok) return null;
          const ct = res.headers.get('content-type') || '';
          if (!ct.includes('application/json')) return null;
          try {
            return await res.json();
          } catch {
            return null;
          }
        })
        .then(data => {
          if (data) {
            GLOBAL_PRAGUE_COURSE_CACHE.set(cacheKey, data);
            GLOBAL_PRAGUE_COURSE_CACHE.set(cleanLine, data);
            if (!applyPragueData(data)) {
              setBrigadeSchedule([]);
              setSelectedCourse(null);
            }
          } else {
            setBrigadeSchedule([]);
            setSelectedCourse(null);
          }
          setLoadingBrigadeSchedule(false);
        })
        .catch(err => {
          console.warn('Unable to fetch Prague route course:', err);
          setBrigadeSchedule([]);
          setSelectedCourse(null);
          setLoadingBrigadeSchedule(false);
        });
      return;
    }

    setLoadingBrigadeSchedule(true);
    fetch(`/api/brigade-schedule?routeId=${encodeURIComponent(lineId)}&brigade=${encodeURIComponent(brigade)}&date=${selectedBrigadeDate}&tripId=${encodeURIComponent(selectedVehicle.tripId || '')}`)
      .then(async res => {
        if (!res.ok) return { success: false };
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return { success: false };
        try {
          return await res.json();
        } catch {
          return { success: false };
        }
      })
      .then(data => {
        if (data && data.success) {
          const rawSchedule = data.schedule || [];
          const schedule = rawSchedule.map((c: any, cIdx: number) => {
            const rawId = c.tripId ? String(c.tripId).trim() : '';
            const validId = (rawId && rawId !== 'undefined' && rawId !== 'null') ? rawId : `course_${c.startTime || '0000'}_${c.endTime || '0000'}_${cIdx}`;
            return {
              ...c,
              tripId: validId
            };
          });
          setBrigadeSchedule(schedule);
          
          if (schedule.length > 0) {
            const currentMinutesNow = (() => {
              const now = getLocalTime();
              return now.getHours() * 60 + now.getMinutes();
            })();

            const activeIdx = getActiveCourseIndex(schedule, selectedVehicle, currentMinutesNow);
            const actCourse = activeIdx !== -1 ? schedule[activeIdx] : schedule[0];

            if (actCourse) {
              if (!isManualCourseSelectedRef.current) {
                setSelectedCourse(actCourse);
              }
            }
          } else {
            setSelectedCourse(null);
          }
        } else {
          setBrigadeSchedule([]);
          setSelectedCourse(null);
        }
        setLoadingBrigadeSchedule(false);
      })
      .catch(err => {
        console.error('Error fetching brigade schedule:', err);
        setBrigadeSchedule([]);
        setSelectedCourse(null);
        setLoadingBrigadeSchedule(false);
      });
  }, [selectedVehicle?.id, selectedVehicle?.lineId, selectedVehicle?.brigade, selectedVehicle?.isDummy, selectedBrigadeDate, customStops, customRoutes, dummyBrigadeControls]);
  
  // Auto-sync active course when selectedVehicle updates real-time position/direction/tripId
  useEffect(() => {
    if (isManualCourseSelectedRef.current) return;
    if (!brigadeSchedule || brigadeSchedule.length === 0 || !selectedVehicle) return;

    const currentMinutesNow = (() => {
      const now = getLocalTime();
      return now.getHours() * 60 + now.getMinutes();
    })();

    const activeIdx = getActiveCourseIndex(brigadeSchedule, selectedVehicle, currentMinutesNow);
    const actCourse = activeIdx !== -1 ? brigadeSchedule[activeIdx] : brigadeSchedule[0];

    if (actCourse && (actCourse.tripId !== selectedCourse?.tripId || actCourse.startTime !== selectedCourse?.startTime)) {
      setSelectedCourse(actCourse);
    }
  }, [
    selectedVehicle?.id,
    selectedVehicle?.tripId,
    selectedVehicle?.direction,
    selectedVehicle?.lat,
    selectedVehicle?.lng,
    selectedVehicle?.delayMinutes,
    brigadeSchedule
  ]);
  
  const prevPositionsRef = useRef<Record<string, { lat: number; lng: number; time: number }>>({});
  const vehicleAnglesRef = useRef<Record<string, number>>({});
  const calculatedSpeedsRef = useRef<Record<string, number>>({});
  const lastVehicleUpdateTimesRef = useRef<Record<string, number>>({});

  // States for search, favorites, and filters
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [filterOpen, setFilterOpen] = useState(showLinesBar);
  const [favsOpen, setFavsOpen] = useState(false);
  const [showFavoritesDashboard, setShowFavoritesDashboard] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [localHistoricOpen, setLocalHistoricOpen] = useState(false);
  const [activeModalConfig, setActiveModalConfig] = useState<any>(null);
  const historicOpen = externalHistoricOpen !== undefined ? externalHistoricOpen : localHistoricOpen;
  const setHistoricOpen = (val: boolean) => {
    if (onExternalToggleHistoric) {
      onExternalToggleHistoric(val);
    } else {
      setLocalHistoricOpen(val);
    }
  };

  const isHistoricButtonActive = useMemo(() => {
    const d = getLocalTime();

    // 1. Check constant schedules
    if (historicButtonConstants?.alwaysSatSunHol && isSatSunOrHoliday(d)) {
      return true;
    }
    if (historicButtonConstants?.alwaysWeekdays && isWeekday(d)) {
      return true;
    }

    // 2. Check dynamic date ranges
    if (historicButtonRanges && historicButtonRanges.length > 0) {
      const todayStr = (() => {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
      })();
      return historicButtonRanges.some((range: any) => {
        if (!range.startDate || !range.endDate) return false;
        return todayStr >= range.startDate && todayStr <= range.endDate;
      });
    }

    return false;
  }, [historicButtonRanges, historicButtonConstants]);

  const [selectedHistoric, setSelectedHistoric] = useState<any[]>([]);

  useEffect(() => {
    if (historicOpen && selectedHistoric.length === 0 && historicVehiclesList.length > 0) {
      const shuffled = [...historicVehiclesList].sort(() => 0.5 - Math.random());
      setSelectedHistoric(shuffled.slice(0, 2));
    }
  }, [historicOpen, selectedHistoric.length, historicVehiclesList]);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const modalSearchInputRef = useRef<HTMLInputElement>(null);
  const [modalSearchVal, setModalSearchVal] = useState('');
  const [debouncedModalSearchVal, setDebouncedModalSearchVal] = useState(modalSearchVal);

  const handleCloseSearchModal = () => {
    setIsSearchModalOpen(false);
    setModalSearchVal('');
  };

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedModalSearchVal(modalSearchVal);
    }, 300);
    return () => clearTimeout(handler);
  }, [modalSearchVal]);

  useEffect(() => {
    if (isSearchModalOpen) {
      if (modalSearchInputRef.current) {
        modalSearchInputRef.current.focus();
      }
      const timer = setTimeout(() => {
        if (modalSearchInputRef.current) {
          modalSearchInputRef.current.focus();
          modalSearchInputRef.current.select();
        }
      }, 50);
      const timer2 = setTimeout(() => {
        if (modalSearchInputRef.current) {
          modalSearchInputRef.current.focus();
        }
      }, 150);
      return () => {
        clearTimeout(timer);
        clearTimeout(timer2);
      };
    }
  }, [isSearchModalOpen]);
  const [favoriteTargetModal, setFavoriteTargetModal] = useState<{
    isOpen: boolean;
    vehicle: any;
  } | null>(null);

  const getGroupsList = (): FavGroup[] => {
    try {
      const saved = localStorage.getItem('albatrosova_favorite_groups');
      return saved ? JSON.parse(saved) : [
        {
          id: 'default',
          name: language === 'pl' ? 'Moje Ulubione' : 'My Favorites',
          stops: [],
          lines: [],
          vehicles: []
        }
      ];
    } catch {
      return [
        {
          id: 'default',
          name: language === 'pl' ? 'Moje Ulubione' : 'My Favorites',
          stops: [],
          lines: [],
          vehicles: []
        }
      ];
    }
  };

  const getGroupsWithItem = (targetType: 'line' | 'vehicle', itemId: string): string[] => {
    const currentGroups = getGroupsList();
    const isGlobalFav = targetType === 'line' 
      ? favoriteLines.includes(itemId)
      : favoriteVehicles.includes(itemId);
      
    const matchingGroups = currentGroups
      .filter(g => {
        const list = targetType === 'line' ? g.lines : g.vehicles;
        return list && list.includes(itemId);
      })
      .map(g => g.id);
      
    if (isGlobalFav && matchingGroups.length === 0) {
      matchingGroups.push('default');
    }
    return matchingGroups;
  };

  const handleSaveFavoriteTarget = (targetType: 'line' | 'vehicle', itemId: string, selectedGroups: string[]) => {
    if (targetType === 'line') {
      setFavoriteLines(prev => {
        const exists = prev.includes(itemId);
        let next = prev;
        if (selectedGroups.length > 0 && !exists) {
          next = [...prev, itemId];
        } else if (selectedGroups.length === 0 && exists) {
          next = prev.filter(id => id !== itemId);
        }
        localStorage.setItem('albatrosova_favorite_lines', JSON.stringify(next));
        return next;
      });
    } else {
      setFavoriteVehicles(prev => {
        const exists = prev.includes(itemId);
        let next = prev;
        if (selectedGroups.length > 0 && !exists) {
          next = [...prev, itemId];
        } else if (selectedGroups.length === 0 && exists) {
          next = prev.filter(num => num !== itemId);
        }
        localStorage.setItem('albatrosova_favorite_vehicles', JSON.stringify(next));
        return next;
      });
    }

    const allGroups = getGroupsList();
    const updatedGroups = allGroups.map(g => {
      const typeKey = targetType === 'line' ? 'lines' : 'vehicles';
      const list = g[typeKey] || [];
      const isGroupSelected = selectedGroups.includes(g.id);
      
      let nextList = list;
      if (isGroupSelected && !list.includes(itemId)) {
        nextList = [...list, itemId];
      } else if (!isGroupSelected && list.includes(itemId)) {
        nextList = list.filter((id: string) => id !== itemId);
      }
      
      return {
        ...g,
        [typeKey]: nextList
      };
    });
    
    localStorage.setItem('albatrosova_favorite_groups', JSON.stringify(updatedGroups));
    
    setFavoriteTargetModal(null);
  };



  const [filterSearchQuery, setFilterSearchQuery] = useState('');
  const [filterVehicleType, setFilterVehicleType] = useState<'all' | 'tram' | 'bus'>('all');
  const [filterVehicleModel, setFilterVehicleModel] = useState<string>('all');
  const [filterStatusState, setFilterStatusState] = useState<'all' | 'przed_czasem' | 'punktualny' | 'opozniony' | 'przerwa' | 'brak_linii'>('all');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [lineChips, setLineChips] = useState<string[]>([]);
  const [chipInput, setChipInput] = useState('');

  const availableModels = useMemo(() => {
    const models = new Set<string>();
    vehicles.forEach(v => {
      if (v.model) models.add(v.model);
    });
    return Array.from(models).sort();
  }, [vehicles]);

  const isLight = mapStyle === 'light';

  const isLightUi = theme === 'light';
  const isMidnightUi = theme === 'midnight';
  const isGrayUi = theme === 'gray';

  // HUD button classes
  const hudBtnClass = isLightUi
    ? 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200 shadow-md'
    : isMidnightUi
      ? 'bg-zinc-950 hover:bg-zinc-900 text-zinc-100 border-zinc-900 shadow-xl'
      : isGrayUi
        ? 'bg-[#485058] hover:bg-[#41484f] text-white border-slate-650'
        : 'bg-[#464e56] hover:bg-[#3e545c] text-white border-slate-700/30'; // dark/default

  // Overlays / Panel containers bg (Filters, Favorites, Search, Legend, Stop Panels)
  const panelBgClass = isLightUi
    ? 'bg-white text-slate-850 border border-slate-200 shadow-xl'
    : isMidnightUi
      ? 'bg-black text-zinc-100 border border-zinc-900 shadow-2xl'
      : isGrayUi
        ? 'bg-[#485058] text-white border border-slate-650'
        : 'bg-slate-900/95 text-white border border-slate-800/80 shadow-2xl';

  // Inputs within panels
  const panelInputClass = isLightUi
    ? 'bg-slate-50 border border-slate-200 text-slate-800 focus:border-slate-500/80 focus:ring-1 focus:ring-slate-500/80'
    : isMidnightUi
      ? 'bg-[#121212] border border-zinc-850 text-zinc-100 focus:border-white focus:ring-1 focus:ring-white'
      : isGrayUi
        ? 'bg-[#41484f] border border-[#525b64] text-white focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
        : 'bg-[#1c212a] border border-slate-800 text-slate-100 focus:border-indigo-500/80';

  // Divider lines inside panels
  const panelDividerClass = isLightUi
    ? 'border-slate-100'
    : isMidnightUi
      ? 'border-zinc-900'
      : isGrayUi
        ? 'border-slate-600/65'
        : 'border-slate-800/60';

  // Text headings
  const panelHeadingClass = isLightUi ? 'text-slate-850 font-bold' : 'text-white font-bold';
  // Text subheadings / secondary text
  const panelSubTextClass = isLightUi ? 'text-slate-500' : 'text-slate-400';
  const panelSubTextLightClass = isLightUi ? 'text-slate-600' : 'text-slate-300';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchModalOpen(false);
      }
    };
    if (isSearchModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchModalOpen]);

  useEffect(() => {
    setFilterOpen(showLinesBar);
  }, [showLinesBar]);

  const [favorites, setFavorites] = useState<string[]>(() => {
    const saved = localStorage.getItem('albatrosova_favorites');
    return saved ? JSON.parse(saved) : [];
  });

  const [favoriteLines, setFavoriteLines] = useState<string[]>(() => {
    const saved = localStorage.getItem('albatrosova_favorite_lines');
    return saved ? JSON.parse(saved) : [];
  });

  const [favoriteVehicles, setFavoriteVehicles] = useState<string[]>(() => {
    const saved = localStorage.getItem('albatrosova_favorite_vehicles');
    return saved ? JSON.parse(saved) : [];
  });

  // Real-time departures from the operator API
  const [realDepartures, setRealDepartures] = useState<any[]>([]);
  const [visibleDeparturesCount, setVisibleDeparturesCount] = useState<number>(100);
  const [stopTimetable, setStopTimetable] = useState<any[]>([]);
  const [stopTimetableData, setStopTimetableData] = useState<{
    weekdayDepartures: any[];
    saturdayDepartures: any[];
    sundayDepartures: any[];
    todayDepartures?: any[];
    tomorrowDepartures?: any[];
  } | null>(null);
    const [loadingRealDepartures, setLoadingRealDepartures] = useState(false);
  const [loadingStopTimetable, setLoadingStopTimetable] = useState(false);
  const [realDeparturesError, setRealDeparturesError] = useState<string | null>(null);

  // Cache for stop departures and timetables (to make loading instantaneous)
  const inProgressPreloadsRef = useRef<Set<string>>(new Set());
  const stopDataCacheRef = useRef<Record<string, {
    realDepartures: any[];
    stopTimetable: any[];
    stopTimetableData: any;
    offlineDeps?: any[];
    fetchedAt: number;
  }>>({});

  // Client-side full departures map (updated via background fetch for all stops)
  const [allDeparturesMap, setAllDeparturesMap] = useState<Record<string, any[]>>({});
  const allDeparturesMapRef = useRef<Record<string, any[]>>({});
  useEffect(() => {
    allDeparturesMapRef.current = allDeparturesMap;
  }, [allDeparturesMap]);

  // Three vertical dots share dropdown states
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [shareToastText, setShareToastText] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<{
    visible: boolean;
    message: string;
    success: boolean;
    color: string;
  } | null>(null);

  // 5-second GPS notice popup state for estimated/dummy vehicles
  const [gpsNoticePopup, setGpsNoticePopup] = useState<string | null>(null);

  useEffect(() => {
    if (selectedVehicle && (selectedVehicle.isNoGps || selectedVehicle.isDummy)) {
      setGpsNoticePopup("Uwaga! Pozycja tego pojazdu jest szacowaną lokalizacją na podstawie rozkładu (brak sygnału GPS pojazdu).");
      const timer = setTimeout(() => {
        setGpsNoticePopup(null);
      }, 5000);
      return () => clearTimeout(timer);
    } else {
      setGpsNoticePopup(null);
    }
  }, [selectedVehicle?.id]);

  // Stop Timetable Modal states
  const [isTimetableModalOpen, setIsTimetableModalOpen] = useState(false);
  const [isStopDiagnosticModalOpen, setIsStopDiagnosticModalOpen] = useState(false);
  const [timetableLoading, setTimetableLoading] = useState(false);
  const [timetableDepartures, setTimetableDepartures] = useState<any[]>([]);
  const [timetableDate, setTimetableDate] = useState<string>('2026-07-14');
  const [timetableFilterLine, setTimetableFilterLine] = useState<string>('all');

  // Stop Panel Tab & Schedule view states
  const [stopPanelTab, setStopPanelTab] = useState<'departures' | 'timetable'>('departures');
  const [selectedDirectionFilter, setSelectedDirectionFilter] = useState<string | null>(null);
  const [departuresFilterMode, setDeparturesFilterMode] = useState<'from_now' | 'all_day'>('from_now');
  const [departuresSelectedDate, setDeparturesSelectedDate] = useState<string>('today');
  const [loadingOfflineDepartures, setLoadingOfflineDepartures] = useState<boolean>(false);
  const [stopDeparturesLimit, setStopDeparturesLimit] = useState<number>(50);
  const [loadedDaysCount, setLoadedDaysCount] = useState<number>(1);
  const [isRefreshingDiagnosticTest, setIsRefreshingDiagnosticTest] = useState<boolean>(false);
  const [diagnosticTestDurationMs, setDiagnosticTestDurationMs] = useState<number | null>(null);
  const [expandedDiagnosticLineId, setExpandedDiagnosticLineId] = useState<string | null>(null);

  const runStopDiagnosticTest = async (stopToTest?: any) => {
    const targetStop = stopToTest || selectedStop;
    if (!targetStop) return;
    setIsRefreshingDiagnosticTest(true);
    const startTime = performance.now();
    try {
      const targetStopId = String(targetStop.id || '').trim();
      delete stopDataCacheRef.current[targetStop.id];
      delete stopDataCacheRef.current[targetStopId];
      const cleanId = targetStopId.replace(/^0+/, '');
      delete stopDataCacheRef.current[cleanId];

      const nowLocal = getLocalTime();
      const year = nowLocal.getFullYear();
      const month = String(nowLocal.getMonth() + 1).padStart(2, '0');
      const day = String(nowLocal.getDate()).padStart(2, '0');
      const todayStr = `${year}-${month}-${day}`;

      const tomorrowLocal = new Date(nowLocal.getTime() + 24 * 60 * 60 * 1000);
      const yTom = tomorrowLocal.getFullYear();
      const mTom = String(tomorrowLocal.getMonth() + 1).padStart(2, '0');
      const dTom = String(tomorrowLocal.getDate()).padStart(2, '0');
      const tomorrowStr = `${yTom}-${mTom}-${dTom}`;

      const [resFull, resScheduleToday, resScheduleTomorrow] = await Promise.all([
        fetch(`/api/stop-timetable?stopId=${encodeURIComponent(targetStopId)}&exact=true&bypassCache=true`).catch(() => null),
        fetch(`/api/stoptimes-schedule?stopId=${encodeURIComponent(targetStopId)}&date=${todayStr}&exact=true`).catch(() => null),
        fetch(`/api/stoptimes-schedule?stopId=${encodeURIComponent(targetStopId)}&date=${tomorrowStr}&exact=true`).catch(() => null)
      ]);

      let data: any = null;
      if (resFull && resFull.ok && (resFull.headers.get('content-type') || '').includes('application/json')) {
        data = await resFull.json().catch(() => null);
      }

      let stoptimesDataToday: any = null;
      let stoptimesDataTomorrow: any = null;
      if (resScheduleToday && resScheduleToday.ok && (resScheduleToday.headers.get('content-type') || '').includes('application/json')) {
        stoptimesDataToday = await resScheduleToday.json().catch(() => null);
      }
      if (resScheduleTomorrow && resScheduleTomorrow.ok && (resScheduleTomorrow.headers.get('content-type') || '').includes('application/json')) {
        stoptimesDataTomorrow = await resScheduleTomorrow.json().catch(() => null);
      }

      let scheduleTodayDepartures: any[] = [];
      if (stoptimesDataToday && Array.isArray(stoptimesDataToday.departures) && stoptimesDataToday.departures.length > 0) {
        scheduleTodayDepartures = stoptimesDataToday.departures.map((d: any) => ({
          ...d,
          headsign: d.stopHeadsign || d.headsign || '',
          routeShortName: d.routeShortName || d.routeId || '',
          departureTime: d.departureTime ? (d.departureTime.length === 5 ? `${d.departureTime}:00` : d.departureTime) : '00:00:00'
        }));
      }

      let scheduleTomorrowDepartures: any[] = [];
      if (stoptimesDataTomorrow && Array.isArray(stoptimesDataTomorrow.departures) && stoptimesDataTomorrow.departures.length > 0) {
        scheduleTomorrowDepartures = stoptimesDataTomorrow.departures.map((d: any) => ({
          ...d,
          headsign: d.stopHeadsign || d.headsign || '',
          routeShortName: d.routeShortName || d.routeId || '',
          departureTime: d.departureTime ? (d.departureTime.length === 5 ? `${d.departureTime}:00` : d.departureTime) : '00:00:00'
        }));
      }

      const dayOfWeekNow = nowLocal.getDay();
      const isTodayWeekday = dayOfWeekNow >= 1 && dayOfWeekNow <= 5;
      const isTodaySaturday = dayOfWeekNow === 6;

      const baseW = (data?.weekdayDepartures && data.weekdayDepartures.length > 0) ? data.weekdayDepartures : [];
      const baseS = (data?.saturdayDepartures && data.saturdayDepartures.length > 0) ? data.saturdayDepartures : [];
      const baseU = (data?.sundayDepartures && data.sundayDepartures.length > 0) ? data.sundayDepartures : [];

      // Combine all sources into rawTimetable so no lines or departures are lost
      const combinedAllTodayMap = new Map<string, any>();
      const addUniqueToCombined = (dep: any) => {
        if (!dep) return;
        const line = String(dep.routeShortName || dep.routeId || dep.line || dep.lineId || '').trim();
        const time = String(dep.departureTime || dep.departure_time || dep.time || dep.theoreticalTime || '').substring(0, 5);
        const head = normalizeHeadsign(dep.headsign || dep.stopHeadsign || dep.direction || dep.destination);
        if (!line || !time) return;
        const key = `${line}_${time}_${head}`;
        if (!combinedAllTodayMap.has(key)) {
          combinedAllTodayMap.set(key, dep);
        }
      };

      if (Array.isArray(data?.timetable)) data.timetable.forEach(addUniqueToCombined);
      if (Array.isArray(data?.departures)) data.departures.forEach(addUniqueToCombined);
      scheduleTodayDepartures.forEach(addUniqueToCombined);

      const baseToday = isTodayWeekday ? baseW : (isTodaySaturday ? baseS : baseU);
      if (Array.isArray(baseToday)) baseToday.forEach(addUniqueToCombined);

      const rawTimetable = Array.from(combinedAllTodayMap.values());

      const ttData = {
        weekdayDepartures: baseW,
        saturdayDepartures: baseS,
        sundayDepartures: baseU,
        todayDepartures: rawTimetable,
        tomorrowDepartures: scheduleTomorrowDepartures
      };

      setStopTimetable(rawTimetable);
      setStopTimetableData(ttData);

      const endTime = performance.now();
      const duration = Math.round(endTime - startTime);
      setDiagnosticTestDurationMs(duration);
    } catch (err) {
      console.error("Diagnostic test error:", err);
    } finally {
      setIsRefreshingDiagnosticTest(false);
    }
  };
  const [timetableSelectedLine, setTimetableSelectedLine] = useState<string | null>(null);
  const [timetableSubTab, setTimetableSubTab] = useState<'weekday' | 'saturday' | 'sunday'>(getCurrentDayType);
  const [timetableSelectedDeparture, setTimetableSelectedDeparture] = useState<any | null>(null);
  const [stopPanelTimetableDeps, setStopPanelTimetableDeps] = useState<any[]>([]);
  const [stopPanelTimetableLoading, setStopPanelTimetableLoading] = useState<boolean>(false);
  const [selectedStopOfflineDeps, setSelectedStopOfflineDeps] = useState<any[]>([]);
  const [timetableSlideDir, setTimetableSlideDir] = useState<number>(1);
  const [favoritesOfflineDepsMap, setFavoritesOfflineDepsMap] = useState<Record<string, any[]>>({});

  // Fetch scheduled departures (offline schedules) for all favorites stops on startup/changes
  useEffect(() => {
    if (!favorites || favorites.length === 0) return;
    
    let isMounted = true;
    const fetchSchedulesForFavorites = async () => {
      try {
        const todayStr = getLocalDateStr();
        const promises = favorites.map(async (stopId) => {
          try {
            // Check cache first to avoid redundant API calls
            const cached = stopDataCacheRef.current[stopId];
            if (cached && cached.offlineDeps) {
              return { stopId, departures: cached.offlineDeps };
            }
            
            const targetSId = resolveCleanStopId(stopId);
            const res = await fetch(`/api/stoptimes-schedule?stopId=${targetSId}&date=${todayStr}&exact=true`).catch(() => null);
            if (res && res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
              const data = await res.json().catch(() => null);
              if (data) {
                const departures = data.departures || [];
                
                // Cache it
                const existing = stopDataCacheRef.current[stopId] || {
                  realDepartures: [],
                  stopTimetable: [],
                  stopTimetableData: null,
                  fetchedAt: 0
                };
                stopDataCacheRef.current[stopId] = {
                  ...existing,
                  offlineDeps: departures,
                  fetchedAt: Date.now()
                };
                
                return { stopId, departures };
              }
            }
          } catch (e) {
            console.warn(`Could not fetch offline departures for favorite stop ${stopId}:`, e);
          }
          return { stopId, departures: [] };
        });

        const results = await Promise.all(promises);
        if (isMounted) {
          const newMap: Record<string, any[]> = {};
          results.forEach(r => {
            newMap[r.stopId] = r.departures;
          });
          setFavoritesOfflineDepsMap(prev => ({ ...prev, ...newMap }));
        }
      } catch (err) {
        console.error("Error loading offline deps for favorites:", err);
      }
    };

    fetchSchedulesForFavorites();
    return () => {
      isMounted = false;
    };
  }, [favorites]);

  // Helper to format brigade as XXX-XX (e.g. 115-01) where XXX is line, XX is brigade
  const getFormattedBrigadeString = (line: string, rawBrig: string) => {
    if (!rawBrig) return '';
    const cleanLine = String(line || '').trim();
    let cleanBrig = String(rawBrig || '').trim();
    if (cleanBrig.includes('-')) {
      return cleanBrig;
    }
    if (/^\d+$/.test(cleanBrig)) {
      cleanBrig = cleanBrig.padStart(2, '0');
    }
    return `${cleanLine}-${cleanBrig}`;
  };

  // Memoized departures list with O(1) matching maps to eliminate UI lagging & stuttering
  const departures = useMemo(() => {
    if (!selectedStop) return [];
    
    const now = getLocalTime();

    const parseTimeStrToMin = (tStr: string) => {
      if (!tStr) return 0;
      const parts = tStr.split(':');
      const h = Number(parts[0] || 0);
      const m = Number(parts[1] || 0);
      return h * 60 + m;
    };
    
    // Create O(1) maps of vehicles for instant matching
    const vehicleByCodeMap = new Map();
    const vehicleByLineBrigadeMap = new Map();
    const vehicleByLineMap = new Map();

    for (const v of vehicles) {
      const sideNum = String(v.sideNumber || '').trim().replace('#', '');
      if (sideNum) {
        vehicleByCodeMap.set(sideNum, v);
      }
      const lineId = String(v.lineId || '').trim().toLowerCase();
      const brigade = String(v.brigade || '').trim().toLowerCase().replace(/^0+/, '');
      if (lineId && brigade) {
        vehicleByLineBrigadeMap.set(`${lineId}_${brigade}`, v);
      }
      if (lineId && !vehicleByLineMap.has(lineId)) {
        vehicleByLineMap.set(lineId, v);
      }
    }

    const cityOperatorName = selectedCity === 'Praha' ? 'DPP' : selectedCity === 'Ostrawa' ? 'DPO' : selectedCity === 'Roma' ? 'ATAC' : selectedCity === 'Milano' ? 'ATM' : selectedCity === 'Wiedeń' ? 'Wiener Linien' : selectedCity === 'Barcelona' ? 'Renfe/FGC/AMB' : '';
    const dayOfWeek = now.getDay();
    let todayOfflineList: any[] = [];
    const hasValidTimetableData = !!(
      stopTimetableData && (
        (stopTimetableData.todayDepartures && stopTimetableData.todayDepartures.length > 0) ||
        (stopTimetableData.tomorrowDepartures && stopTimetableData.tomorrowDepartures.length > 0) ||
        (stopTimetableData.weekdayDepartures && stopTimetableData.weekdayDepartures.length > 0) ||
        (stopTimetableData.saturdayDepartures && stopTimetableData.saturdayDepartures.length > 0) ||
        (stopTimetableData.sundayDepartures && stopTimetableData.sundayDepartures.length > 0)
      )
    );

    if (hasValidTimetableData) {
      if (stopTimetableData.todayDepartures && stopTimetableData.todayDepartures.length > 0) {
        todayOfflineList = stopTimetableData.todayDepartures;
      } else if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        todayOfflineList = stopTimetableData.weekdayDepartures || [];
      } else if (dayOfWeek === 6) {
        todayOfflineList = stopTimetableData.saturdayDepartures || [];
      } else {
        todayOfflineList = stopTimetableData.sundayDepartures || [];
      }
    } else if (stopTimetable && stopTimetable.length > 0) {
      todayOfflineList = stopTimetable;
    }

    // Map real-time departures
    const realMapped = (realDepartures || [])
      .map((dep, idx) => {
        const hasGps = !!dep.estimatedTime;
        const schedTime = parseLocalDate(dep.theoreticalTime);
        const scheduledTime = dep.departureTime || dep.time || (dep.theoreticalTime && dep.theoreticalTime.includes('T') ? dep.theoreticalTime.split('T')[1].slice(0, 5) : getLocalTimeString(schedTime));
        const lineColor = getCustomLineColor(dep.routeShortName);
        
        // Match real-time departure to offline timetable to find real brigade/tripId
        let matchedOffline: any = null;
        if (todayOfflineList.length > 0) {
          const depRoute = String(dep.routeShortName).trim().toLowerCase();
          
          // Match by same route and scheduled time exactly
          matchedOffline = todayOfflineList.find((off: any) => {
            const offRoute = String(off.routeShortName || '').trim().toLowerCase();
            const offTime = String(off.departureTime || '').substring(0, 5); // e.g., "13:14"
            return offRoute === depRoute && offTime === scheduledTime;
          });

          // Fallback: match by closest time within 10 minutes tolerance
          if (!matchedOffline) {
            let bestDiff = Infinity;
            const depMin = parseTimeStrToMin(scheduledTime);
            for (const off of todayOfflineList) {
              const offRoute = String(off.routeShortName || '').trim().toLowerCase();
              if (offRoute === depRoute) {
                const offTime = String(off.departureTime || '').substring(0, 5);
                const diff = Math.abs(parseTimeStrToMin(offTime) - depMin);
                if (diff < bestDiff && diff <= 10) {
                  bestDiff = diff;
                  matchedOffline = off;
                }
              }
            }
          }
        }

        let realTripId = dep.tripId || matchedOffline?.tripId || '';
        let realBrigade = matchedOffline?.brigade || '';
        let formattedBrigade = dep.vehicleService || matchedOffline?.busServiceName || '';
        
        if (!formattedBrigade && realBrigade) {
          formattedBrigade = `${dep.routeShortName}-${realBrigade}`;
        }
        if (!realBrigade && formattedBrigade) {
          realBrigade = formattedBrigade.includes('-') ? formattedBrigade.split('-')[1] : formattedBrigade;
        }
        
        const isTram = dep.type === 'tram' || dep.vehicleType === 'tram';
        const vehicleCodeStr = String(dep.vehicleCode || '').trim();
        const isOstravaDep = ((selectedCity as any) === "Ostrawa" || (selectedCity as any) === "Ostrava") || (dep as any)?.cityName === "Ostrawa";
        const specs = vehicleCodeStr ? (isOstravaDep ? getOstravaVehicleSpecs(vehicleCodeStr, dep) : getVehicleSpecs(vehicleCodeStr, dep)) : null;
        const carrier = dep.operatorName || dep.operator || dep.carrier || specs?.carrier || cityOperatorName;
        
        // Match matchingVehicle using O(1) maps
        let matchingVehicle = null;
        if (dep.vehicleCode) {
          const cleanCode = String(dep.vehicleCode).trim().replace('#', '');
          matchingVehicle = vehicleByCodeMap.get(cleanCode) || null;
        }
        const lineName = String(dep.routeShortName || dep.lineId || dep.lineName || '').trim().toLowerCase();
        if (!matchingVehicle) {
          const rawBrigade = String(formattedBrigade).trim().toLowerCase();
          let brigadeNum = rawBrigade;
          if (rawBrigade.includes('-')) {
            brigadeNum = rawBrigade.split('-')[1];
          }
          const cleanBrigade = brigadeNum.replace(/^0+/, '');
          if (lineName && cleanBrigade) {
            matchingVehicle = vehicleByLineBrigadeMap.get(`${lineName}_${cleanBrigade}`) || null;
          }
        }

        const isDoingAnotherCourse = (() => {
          if (!matchingVehicle) return false;
          
          const vehicleTripId = String(matchingVehicle.tripId || '').trim();
          const depTripId = String(realTripId || '').trim();
          
          if (vehicleTripId && depTripId) {
            return vehicleTripId !== depTripId;
          }
          
          // Fallback if tripId is missing: check time difference
          const depTimeMin = parseTimeStrToMin(scheduledTime);
          const nowMin = now.getHours() * 60 + now.getMinutes();
          const timeDiff = depTimeMin - nowMin;
          
          if (timeDiff > 20 || timeDiff < -15) {
            return true;
          }
          return false;
        })();

        const finalHasGps = (matchingVehicle && (matchingVehicle as any).isOffline ? false : hasGps);
        const finalVehicleCode = dep.vehicleCode || '';

        let delay = Math.round((dep.delayInSeconds || 0) / 60);
        let estTime = parseLocalDate(dep.estimatedTime || dep.theoreticalTime);

        // ALWAYS prefer the matched live vehicle's delay over the stale stop-board delay!
        if (matchingVehicle && typeof matchingVehicle.delayMinutes === 'number' && !isDoingAnotherCourse) {
          const depTimeMin = parseTimeStrToMin(scheduledTime);
          const nowMin = now.getHours() * 60 + now.getMinutes();
          const timeDiff = depTimeMin - nowMin;
          const isImminentCourse = timeDiff >= -30 && timeDiff <= 45;

          if (isImminentCourse) {
            delay = matchingVehicle.delayMinutes;
            estTime = new Date(schedTime.getTime() + delay * 60 * 1000);
          } else {
            matchingVehicle = null;
          }
        }

        const diffMs = estTime.getTime() - now.getTime();
        let arrivalTimeMinutes = Math.round(diffMs / (1000 * 60));
        let resolvedHasGps = finalHasGps;

        // DO NOT TRANSFER DELAYS OR GPS TO COURSES MORE THAN 35 MINUTES IN THE FUTURE!
        if (arrivalTimeMinutes > 35) {
          delay = 0;
          estTime = schedTime;
          resolvedHasGps = false;
        }

        const estimatedTime = getLocalTimeString(estTime);

        return {
          lineId: dep.routeShortName,
          lineName: dep.routeShortName,
          lineColor,
          type: isTram ? 'tram' : 'bus',
          direction: cleanDestinationName(dep.headsign || 'Kierunek nieznany'),
          arrivalTimeMinutes,
          delay,
          rawDelayInSeconds: delay * 60,
          scheduledTime,
          estimatedTime,
          dayLabel: '',
          vehicleService: formattedBrigade,
          brigade: realBrigade || dep.brigade || (formattedBrigade && formattedBrigade.includes('-') ? formattedBrigade.split('-')[1] : formattedBrigade) || '',
          tripId: realTripId,
          carrier,
          hasGps: resolvedHasGps,
          vehicleCode: finalVehicleCode,
          diffMs,
          isDoingAnotherCourse,
          matchingVehicle
        };
      })
      .filter(dep => {
        if (dep.diffMs < -30 * 60 * 1000) {
          return false;
        }
        if (!dep.hasGps && !dep.matchingVehicle && dep.diffMs < 0) {
          if (departuresFilterMode === 'from_now' && dep.diffMs < -15 * 60 * 1000) {
            return false;
          }
        }
        return true;
      });

    const normalizeHeadsign = (h: string) => {
      return String(h || '')
        .toLowerCase()
        .replace(/\s*\d+$/, '')
        .replace(/[^\w\s\u00C0-\u024F]/g, '')
        .trim();
    };

    const isUnknownHeadsign = (h: string) => {
      const norm = String(h || '').trim().toLowerCase();
      return !norm || norm === 'nieznany' || norm === 'nieznana' || norm === 'unknown' || norm === 'kierunek nieznany' || norm === 'kierunek: nieznany' || norm === 'brak' || norm === 'brak danych' || norm === 'nieznany kierunek';
    };

    const parseTimeToMin = (timeStr: string) => {
      if (!timeStr || !timeStr.includes(':')) return -9999;
      const p = timeStr.split(':');
      return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
    };

    const isAlreadyInReal = (routeShortName: string, scheduledTime: string, headsign: string, tripId?: string, brigade?: string) => {
      const normRoute = normalizeLineId(routeShortName);
      const normHead = normalizeHeadsign(headsign);
      const isHeadUnknown = isUnknownHeadsign(headsign);
      const sMin = parseTimeToMin(scheduledTime);
      const cleanBrig = String(brigade || '').replace(/^.*-/, '').replace(/^0+/, '').trim().toLowerCase();

      return realMapped.some(r => {
        const rRoute = normalizeLineId(r.lineName);
        if (rRoute !== normRoute) return false;

        const rSched = String(r.scheduledTime || '');
        const rMin = parseTimeToMin(rSched);
        const minDiff = Math.abs(rMin - sMin);

        // If same tripId, match immediately
        if (tripId && r.tripId && String(r.tripId).trim() === String(tripId).trim()) return true;

        const rBrig = String(r.brigade || r.vehicleService || '').replace(/^.*-/, '').replace(/^0+/, '').trim().toLowerCase();
        const rHead = normalizeHeadsign(r.direction);
        const isRHeadUnknown = isUnknownHeadsign(r.direction);
        const dirMatch = isHeadUnknown || isRHeadUnknown || !rHead || !normHead || (rHead.includes(normHead) || normHead.includes(rHead) || rHead.slice(0, 5) === normHead.slice(0, 5));

        // 0. If same line and departure within 2 minutes of scheduled time -> match (prevents duplicate line departures with GPS / wrong attached course)
        if (minDiff <= 2) return true;

        // 1. If same brigade and departure time within 4 minutes -> match!
        if (cleanBrig && rBrig && cleanBrig === rBrig && minDiff <= 4) return true;

        // 2. Also check if real departure estimated time matches scheduled time closely
        const rEstMin = parseTimeToMin(String(r.estimatedTime || ''));
        const estDiff = Math.abs(rEstMin - sMin);
        if (estDiff <= 3 && (dirMatch || r.hasGps || r.matchingVehicle)) return true;

        return false;
      });
    };

    const isCustomStopSel = (selectedStop as any)?.isCustomDummy || (customStops && customStops[selectedStop.id]);

    const scheduledMapped: any[] = [];
    const seenOfflineKeys = new Set<string>();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    if (departuresSelectedDate !== 'today') {
      // User is viewing a specific future date or all 7 days of the week
      for (const off of selectedStopOfflineDeps || []) {
        if (departuresSelectedDate !== 'all_week' && off.date && off.date !== departuresSelectedDate) {
          continue;
        }

        const lineName = String(off.routeShortName || off.routeId || off.line || off.lineId || '').trim();
        if (!lineName) continue;

        const scheduledTime = String(off.departureTime || off.time || off.theoreticalTime || '').substring(0, 5);
        if (!scheduledTime || !scheduledTime.includes(':')) continue;

        const direction = cleanDestinationName(off.stopHeadsign || off.headsign || off.direction || off.destination || 'Kierunek nieznany');
        const tripId = off.tripId || '';
        const offBrigade = off.brigade || (off.busServiceName && off.busServiceName.includes('-') ? off.busServiceName.split('-')[1] : off.busServiceName) || '';

        const normLine = normalizeLineId(lineName);
        const normDir = normalizeHeadsign(direction);
        const depDate = off.date || '';
        const key = `${depDate}_${normLine}_${scheduledTime}_${normDir}`;
        if (seenOfflineKeys.has(key)) continue;
        seenOfflineKeys.add(key);

        const parts = scheduledTime.split(':');
        const schedHour = parseInt(parts[0], 10) || 0;
        const schedMinute = parseInt(parts[1], 10) || 0;
        const schedMin = schedHour * 60 + schedMinute;

        const dayOffset = typeof off.dayOffset === 'number' ? off.dayOffset : 0;
        const diffMin = (dayOffset * 1440 + schedMin) - nowMin;
        const diffMs = diffMin * 60 * 1000;

        const isTram = off.type === 'tram' || off.vehicleType === 'tram';
        const lineColor = getCustomLineColor(lineName);
        const formattedBrigade = offBrigade ? `${lineName}-${offBrigade}` : '';

        scheduledMapped.push({
          lineId: lineName,
          lineName: lineName,
          lineColor,
          type: isTram ? 'tram' : 'bus',
          direction,
          arrivalTimeMinutes: diffMin,
          delay: 0,
          rawDelayInSeconds: 0,
          scheduledTime,
          estimatedTime: scheduledTime,
          date: off.date,
          dayOffset,
          dayLabel: off.dayLabel || (off.date ? off.date : ''),
          fullDayName: off.fullDayName || '',
          isTomorrow: off.isTomorrow || dayOffset === 1,
          isFutureDay: off.isFutureDay || dayOffset > 0,
          vehicleService: formattedBrigade,
          brigade: offBrigade,
          tripId,
          carrier: off.operatorName || off.operator || off.carrier || cityOperatorName,
          hasGps: false,
          vehicleCode: '',
          diffMs,
          isDoingAnotherCourse: false,
          matchingVehicle: null,
          isScheduledOnly: true
        });
      }
    } else {
      // Gather offline schedule departures for TODAY only to avoid duplicates across days
      const currentDayBaseDeps = dayOfWeek >= 1 && dayOfWeek <= 5
        ? (stopTimetableData?.weekdayDepartures || [])
        : (dayOfWeek === 6 ? (stopTimetableData?.saturdayDepartures || []) : (stopTimetableData?.sundayDepartures || []));

      const dynamicCustomDeps = (selectedStop && (customStops || customRoutes))
        ? generateDynamicDeparturesForStop(selectedStop, customStops, customRoutes, stops, dayOfWeek === 0 ? 'sunday' : (dayOfWeek === 6 ? 'saturday' : 'weekday'))
        : [];

      const rawOfflineList = [
        ...(dynamicCustomDeps || []),
        ...(selectedStopOfflineDeps?.filter((d: any) => !d.dayOffset || d.dayOffset === 0) || []),
        ...(stopTimetable || []),
        ...(stopTimetableData?.todayDepartures || []),
        ...(currentDayBaseDeps || []),
        ...(todayOfflineList || [])
      ];

      for (const off of rawOfflineList) {
        const lineName = String(off.routeShortName || off.routeId || off.line || off.lineId || '').trim();
        if (!lineName) continue;

        const scheduledTime = String(off.departureTime || off.time || off.theoreticalTime || '').substring(0, 5);
        if (!scheduledTime || !scheduledTime.includes(':')) continue;

        const direction = cleanDestinationName(off.stopHeadsign || off.headsign || off.direction || off.destination || 'Kierunek nieznany');
        const tripId = off.tripId || '';
        const offBrigade = off.brigade || (off.busServiceName && off.busServiceName.includes('-') ? off.busServiceName.split('-')[1] : off.busServiceName) || '';

        const normLine = normalizeLineId(lineName);
        const normDir = normalizeHeadsign(direction);
        const key = `${normLine}_${scheduledTime}_${normDir}`;
        if (seenOfflineKeys.has(key)) continue;
        seenOfflineKeys.add(key);

        if (isAlreadyInReal(lineName, scheduledTime, direction, tripId, offBrigade)) {
          continue;
        }

        const parts = scheduledTime.split(':');
        const schedHour = parseInt(parts[0], 10) || 0;
        const schedMinute = parseInt(parts[1], 10) || 0;
        const schedMin = schedHour * 60 + schedMinute;

        let diffMin = schedMin - nowMin;
        if (diffMin < -720) {
          diffMin += 1440; // Overnight departure (e.g. now 23:50, sched 00:15)
        }
        const diffMs = diffMin * 60 * 1000;

        // Filter based on departuresFilterMode ('from_now' vs 'all_day')
        if (diffMin < -30) {
          continue;
        }
        if (departuresFilterMode === 'from_now' && diffMin < -15) {
          continue;
        }

        const isTram = off.type === 'tram' || off.vehicleType === 'tram';
        const lineColor = getCustomLineColor(lineName);
        const brigade = off.brigade || (off.busServiceName && off.busServiceName.includes('-') ? off.busServiceName.split('-')[1] : off.busServiceName) || '';
        const formattedBrigade = brigade ? `${lineName}-${brigade}` : '';

        let matchedVehicle = null;
        const cleanLine = lineName.toLowerCase().trim();
        const cleanBrig = brigade.trim().toLowerCase().replace(/^0+/, '');
        // ONLY match live vehicle if the departure is IMMINENT (within -15 to +35 minutes from now)
        if (cleanLine && cleanBrig && diffMin >= -15 && diffMin <= 35) {
          const candidate = vehicleByLineBrigadeMap.get(`${cleanLine}_${cleanBrig}`) || null;
          if (candidate) {
            const vDir = normalizeHeadsign(candidate.direction || '');
            const depDir = normalizeHeadsign(direction);
            const isDirOk = !vDir || !depDir || vDir.includes(depDir) || depDir.includes(vDir) || vDir.slice(0, 5) === depDir.slice(0, 5);
            if (isDirOk) {
              matchedVehicle = candidate;
            }
          }
        }

        const hasVehicleGps = matchedVehicle ? !(matchedVehicle as any).isOffline : false;
        const offDelay = (matchedVehicle && typeof matchedVehicle.delayMinutes === 'number') ? matchedVehicle.delayMinutes : 0;
        let offEstTime = scheduledTime;
        if (offDelay !== 0) {
          const parts = scheduledTime.split(':');
          const h = parseInt(parts[0], 10) || 0;
          const m = parseInt(parts[1], 10) || 0;
          const totalM = h * 60 + m + offDelay;
          const newH = Math.floor((totalM + 1440) / 60) % 24;
          const newM = (totalM + 1440) % 60;
          offEstTime = `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
        }

        scheduledMapped.push({
          lineId: lineName,
          lineName: lineName,
          lineColor,
          type: isTram ? 'tram' : 'bus',
          direction,
          arrivalTimeMinutes: diffMin,
          delay: offDelay,
          rawDelayInSeconds: offDelay * 60,
          scheduledTime,
          estimatedTime: offEstTime,
          dayLabel: diffMin < -5 ? (language === 'pl' ? 'miniony' : 'past') : '',
          vehicleService: formattedBrigade,
          brigade,
          tripId,
          carrier: off.operatorName || off.operator || off.carrier || cityOperatorName,
          hasGps: hasVehicleGps,
          vehicleCode: matchedVehicle ? (matchedVehicle.sideNumber || matchedVehicle.id || '') : '',
          diffMs,
          isDoingAnotherCourse: false,
          matchingVehicle: matchedVehicle,
          isScheduledOnly: !hasVehicleGps
        });
      }

      // If loadedDaysCount > 1, also append upcoming days from selectedStopOfflineDeps
      if (loadedDaysCount > 1 && Array.isArray(selectedStopOfflineDeps)) {
        for (const off of selectedStopOfflineDeps) {
          const dayOffset = typeof off.dayOffset === 'number' ? off.dayOffset : 0;
          if (dayOffset <= 0 || dayOffset >= loadedDaysCount) continue;

          const lineName = String(off.routeShortName || off.routeId || off.line || '').trim();
          if (!lineName) continue;

          const scheduledTime = String(off.departureTime || off.time || off.theoreticalTime || '').substring(0, 5);
          if (!scheduledTime || !scheduledTime.includes(':')) continue;

          const direction = cleanDestinationName(off.stopHeadsign || off.headsign || off.direction || off.destination || 'Kierunek nieznany');
          const tripId = off.tripId || '';

          const key = `day_${dayOffset}_${lineName}_${scheduledTime}_${direction}`;
          if (seenOfflineKeys.has(key)) continue;
          seenOfflineKeys.add(key);

          const parts = scheduledTime.split(':');
          const schedHour = parseInt(parts[0], 10) || 0;
          const schedMinute = parseInt(parts[1], 10) || 0;
          const schedMin = schedHour * 60 + schedMinute;

          const diffMin = (dayOffset * 1440 + schedMin) - nowMin;
          const diffMs = diffMin * 60 * 1000;

          const isTram = off.type === 'tram' || off.vehicleType === 'tram';
          const lineColor = getCustomLineColor(lineName);
          const brigade = off.brigade || (off.busServiceName && off.busServiceName.includes('-') ? off.busServiceName.split('-')[1] : off.busServiceName) || '';
          const formattedBrigade = brigade ? `${lineName}-${brigade}` : '';

          scheduledMapped.push({
            lineId: lineName,
            lineName: lineName,
            lineColor,
            type: isTram ? 'tram' : 'bus',
            direction,
            arrivalTimeMinutes: diffMin,
            delay: 0,
            rawDelayInSeconds: 0,
            scheduledTime,
            estimatedTime: scheduledTime,
            date: off.date,
            dayOffset,
            dayLabel: off.dayLabel || (dayOffset === 1 ? (language === 'pl' ? 'Jutro' : 'Tomorrow') : `+${dayOffset}d`),
            isTomorrow: dayOffset === 1,
            isFutureDay: true,
            vehicleService: formattedBrigade,
            brigade,
            tripId,
            carrier: off.operatorName || off.operator || off.carrier || cityOperatorName,
            hasGps: false,
            vehicleCode: '',
            diffMs,
            isDoingAnotherCourse: false,
            matchingVehicle: null,
            isScheduledOnly: true
          });
        }
      } else if (stopTimetableData?.tomorrowDepartures && stopTimetableData.tomorrowDepartures.length > 0) {
        // Fallback for tomorrow departures from stopTimetableData if loadedDaysCount === 1 and available
        for (const off of stopTimetableData.tomorrowDepartures) {
          const lineName = String(off.routeShortName || off.routeId || off.line || '').trim();
          if (!lineName) continue;

          const scheduledTime = String(off.departureTime || off.time || off.theoreticalTime || '').substring(0, 5);
          if (!scheduledTime || !scheduledTime.includes(':')) continue;

          const direction = cleanDestinationName(off.stopHeadsign || off.headsign || off.direction || off.destination || 'Kierunek nieznany');
          const tripId = off.tripId || '';

          const key = `tomorrow_${lineName}_${scheduledTime}_${direction}`;
          if (seenOfflineKeys.has(key)) continue;
          seenOfflineKeys.add(key);

          const parts = scheduledTime.split(':');
          const schedHour = parseInt(parts[0], 10) || 0;
          const schedMinute = parseInt(parts[1], 10) || 0;
          const schedMin = schedHour * 60 + schedMinute;

          const diffMin = (1440 + schedMin) - nowMin;
          const diffMs = diffMin * 60 * 1000;

          const isTram = off.type === 'tram' || off.vehicleType === 'tram';
          const lineColor = getCustomLineColor(lineName);
          const brigade = off.brigade || (off.busServiceName && off.busServiceName.includes('-') ? off.busServiceName.split('-')[1] : off.busServiceName) || '';
          const formattedBrigade = brigade ? `${lineName}-${brigade}` : '';

          scheduledMapped.push({
            lineId: lineName,
            lineName: lineName,
            lineColor,
            type: isTram ? 'tram' : 'bus',
            direction,
            arrivalTimeMinutes: diffMin,
            delay: 0,
            rawDelayInSeconds: 0,
            scheduledTime,
            estimatedTime: scheduledTime,
            dayLabel: language === 'pl' ? 'Jutro' : 'Tomorrow',
            isTomorrow: true,
            isFutureDay: true,
            vehicleService: formattedBrigade,
            brigade,
            tripId,
            carrier: off.operatorName || off.operator || off.carrier || cityOperatorName,
            hasGps: false,
            vehicleCode: '',
            diffMs,
            isDoingAnotherCourse: false,
            matchingVehicle: null,
            isScheduledOnly: true
          });
        }
      }
    }

    const allCombined = departuresSelectedDate === 'today' ? [...realMapped, ...scheduledMapped] : [...scheduledMapped];

    // Sort departures chronologically
    const sortedDeps = [...allCombined].sort((a, b) => {
      const isArrival = (dep: any) => {
        const dir = String(dep.direction || '').toLowerCase();
        return dir.includes('przyjazd') || dir.includes('arrival');
      };

      const isArrA = isArrival(a);
      const isArrB = isArrival(b);
      const isSameVehicle = a.vehicleCode && b.vehicleCode && a.vehicleCode === b.vehicleCode;
      const isSameLineService = a.lineName === b.lineName && a.vehicleService === b.vehicleService;

      // If one is an arrival and the other is a departure for the same vehicle/service,
      // the arrival must ALWAYS come first!
      if ((isSameVehicle || isSameLineService) && isArrA !== isArrB) {
        return isArrA ? -1 : 1;
      }

      // Rule 1: Sort primarily by remaining time to departure/arrival (diffMs)
      if (a.diffMs !== b.diffMs) {
        return a.diffMs - b.diffMs;
      }
      
      // Rule 2: Prioritize GPS real-time (hasGps = true) over scheduled offline
      if (a.hasGps !== b.hasGps) {
        return a.hasGps ? -1 : 1;
      }
      
      // Rule 3: Compare scheduled times chronologically
      if (a.scheduledTime !== b.scheduledTime) {
        return a.scheduledTime < b.scheduledTime ? -1 : 1;
      }
      
      // Rule 4: Sort by route number as a fallback
      const numA = parseInt(a.lineName, 10);
      const numB = parseInt(b.lineName, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        if (numA !== numB) return numA - numB;
      }
      return a.lineName < b.lineName ? -1 : (a.lineName > b.lineName ? 1 : 0);
    });

    // Deduplicate departures by line, scheduled time, day label, and clean direction
    const dedupMap = new Map<string, any>();
    for (const dep of sortedDeps) {
      const normLine = normalizeLineId(dep.lineName);
      const normDir = normalizeHeadsign(dep.direction);
      const day = dep.dayLabel || dep.date || '';
      const sched = dep.scheduledTime;
      const schedMin = parseTimeToMin(sched);
      const isUnknown = isUnknownHeadsign(dep.direction);

      let existingKeyToReplace: string | null = null;
      let isDuplicate = false;

      for (const [existingKey, existingDep] of dedupMap.entries()) {
        const normExLine = normalizeLineId(existingDep.lineName);
        const exSched = existingDep.scheduledTime;
        const exSchedMin = parseTimeToMin(exSched);
        const exDay = existingDep.dayLabel || existingDep.date || '';

        const minDiff = Math.abs(exSchedMin - schedMin);

        if (normExLine === normLine && exDay === day && minDiff <= 3) {
          const exUnknown = isUnknownHeadsign(existingDep.direction);
          const exNormDir = normalizeHeadsign(existingDep.direction);

          const depBrigClean = String(dep.brigade || dep.vehicleService || '').replace(/^.*-/, '').replace(/^0+/, '').trim().toLowerCase();
          const exBrigClean = String(existingDep.brigade || existingDep.vehicleService || '').replace(/^.*-/, '').replace(/^0+/, '').trim().toLowerCase();

          const sameBrigade = depBrigClean && exBrigClean && depBrigClean === exBrigClean;
          const sameTrip = dep.tripId && existingDep.tripId && String(dep.tripId).trim() === String(existingDep.tripId).trim();
          const dirMatch = isUnknown || exUnknown || !exNormDir || !normDir || exNormDir === normDir || exNormDir.includes(normDir) || normDir.includes(exNormDir) || exNormDir.slice(0, 5) === normDir.slice(0, 5);

          if (sameTrip || minDiff <= 1 || (minDiff <= 2 && (dirMatch || dep.hasGps || existingDep.hasGps)) || (sameBrigade && minDiff <= 4)) {
            isDuplicate = true;
            if (exUnknown && !isUnknown) {
              existingKeyToReplace = existingKey;
            } else if (!existingDep.hasGps && dep.hasGps) {
              existingKeyToReplace = existingKey;
            } else if (!existingDep.matchingVehicle && dep.matchingVehicle) {
              existingKeyToReplace = existingKey;
            }
            break;
          }
        }
      }

      if (existingKeyToReplace) {
        dedupMap.delete(existingKeyToReplace);
        const newKey = `${normLine}_${sched}_${day}_${normDir}`;
        dedupMap.set(newKey, dep);
      } else if (!isDuplicate) {
        const newKey = `${normLine}_${sched}_${day}_${normDir}`;
        dedupMap.set(newKey, dep);
      }
    }

    const finalDeps = Array.from(dedupMap.values());

    if (selectedStop) {
      const filtered = finalDeps.filter(dep => {
        const dir = String(dep.direction || dep.headsign || dep.stopHeadsign || '').toLowerCase();
        const isArr = dir.includes('przyjazd') || dir.includes('arrival') || dir.includes('zjazd') || dir.includes('techniczny');
        if (isArr) return false;
        if (hideArrivalsAtTerminalStops && isSameTerminal(dir, selectedStop.name || '')) return false;
        return true;
      });

      if (departuresSelectedDate === 'today') {
        // Show at most 1 past departure for today
        const past = filtered.filter(dep => dep.arrivalTimeMinutes < 0);
        const future = filtered.filter(dep => dep.arrivalTimeMinutes >= 0);
        const latestPast = past.slice(-1);
        return [...latestPast, ...future];
      }
      return filtered;
    }
    return finalDeps;
  }, [selectedStop, realDepartures, stopTimetable, stopTimetableData, selectedStopOfflineDeps, departuresFilterMode, departuresSelectedDate, loadedDaysCount, vehicles, language, hideArrivalsAtTerminalStops]);

  // Filter departures by selected direction
  const displayedDepartures = useMemo(() => {
    let result = departures;

    if (selectedDirectionFilter) {
      const filterNorm = normalizeHeadsign(selectedDirectionFilter);
      result = result.filter(dep => {
        const destStr = dep.direction || dep.headsign || dep.stopHeadsign || dep.busServiceName || dep.tripHeadsign || dep.routeHeadsign || '';
        const destNorm = normalizeHeadsign(destStr);
        if (!destNorm) return false;
        return destNorm.includes(filterNorm) || filterNorm.includes(destNorm) || destStr.toLowerCase().includes(selectedDirectionFilter.toLowerCase()) || selectedDirectionFilter.toLowerCase().includes(destStr.toLowerCase());
      });
    }

    return result;
  }, [departures, selectedDirectionFilter, selectedStop]);

  // Robust helper to resolve real-time & timetable departures for any stop ID variant
  const getDeparturesForStopId = useCallback((sId: string): any[] => {
    if (!sId) return [];
    const rawId = String(sId).trim();
    const targetStopId = resolveCleanStopId(rawId);
    const cleanId = targetStopId;

    if (customStops) {
      const cs = customStops[rawId] || customStops[cleanId] || customStops[targetStopId];
      if (cs && cs.departures && cs.departures.length > 0) {
        return cs.departures.map((d: any) => ({
          id: d.id,
          routeId: d.lineId,
          routeShortName: d.lineId,
          headsign: d.headsign || 'Przystanek Końcowy',
          theoreticalTime: d.departureTime,
          estimatedTime: d.departureTime,
          scheduledTime: d.departureTime,
          isDummy: true
        }));
      }
    }

    if (selectedStop) {
      const selRaw = String(selectedStop.id || '').trim();
      const selTarget = resolveCleanStopId(selectedStop);
      if (rawId === selRaw || cleanId === selTarget || targetStopId === selTarget) {
        if (departures && departures.length > 0) return departures;
        if (realDepartures && realDepartures.length > 0) return realDepartures;
      }
    }

    // 1. Check allDeparturesMapRef
    const mapDeps = allDeparturesMapRef.current[rawId] || 
                    allDeparturesMapRef.current[targetStopId] || 
                    allDeparturesMapRef.current[cleanId];
    if (mapDeps && mapDeps.length > 0) return mapDeps;

    // 2. Check stopDataCacheRef
    const cached = stopDataCacheRef.current[rawId] || 
                   stopDataCacheRef.current[targetStopId] || 
                   stopDataCacheRef.current[cleanId];
    if (cached) {
      if (cached.realDepartures && cached.realDepartures.length > 0) return cached.realDepartures;
      if (cached.offlineDeps && cached.offlineDeps.length > 0) return cached.offlineDeps;
      if (cached.stopTimetable && cached.stopTimetable.length > 0) return cached.stopTimetable;
    }

    return [];
  }, [selectedStop?.id, departures, realDepartures, customStops]);

  useEffect(() => {
    setVisibleDeparturesCount(100);
  }, [selectedStop?.id]);

  useEffect(() => {
    if (!expandedOfflineDepId || !departures || departures.length === 0) {
      setExpandedCourseData(null);
      return;
    }

    const dep = departures.find((d: any, idx: number) => {
      const depId = `${d.lineId}-${d.scheduledTime}-${idx}`;
      return depId === expandedOfflineDepId;
    });

    if (!dep) {
      setExpandedCourseData(null);
      return;
    }

    let isSubscribed = true;
    const fetchExpandedCourse = async () => {
      setExpandedCourseLoading(true);
      setExpandedCourseData(null);
      try {
        const rawBrigade = dep.brigade || dep.vehicleService || '04';
        const cleanBrigade = rawBrigade.includes('-') ? rawBrigade.split('-')[1] : rawBrigade;
        
        const dateParam = selectedBrigadeDate || getLocalDateStr();
        const res = await fetch(`/api/brigade-schedule?routeId=${encodeURIComponent(dep.lineId)}&brigade=${encodeURIComponent(cleanBrigade)}&date=${dateParam}&tripId=${encodeURIComponent(dep.tripId || '')}`);
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (isSubscribed && data && data.success && data.schedule && data.schedule.length > 0) {
            const targetCourse = findMatchingCourse(data.schedule, dep, selectedStop);
            if (targetCourse) {
              setExpandedCourseData(targetCourse);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching expanded course data:', err);
      } finally {
        if (isSubscribed) {
          setExpandedCourseLoading(false);
        }
      }
    };

    fetchExpandedCourse();

    return () => {
      isSubscribed = false;
    };
  }, [expandedOfflineDepId, departures, selectedBrigadeDate, selectedStop?.id]);

  useEffect(() => {
    if (isTimetableModalOpen && selectedStop) {
      const fetchTimetableSchedule = async () => {
        setTimetableLoading(true);
        try {
          const targetSId = resolveCleanStopId(selectedStop);
          const res = await fetch(`/api/stoptimes-schedule?stopId=${targetSId}&date=${timetableDate}&exact=true`);
          if (res.ok) {
            const data = await res.json().catch(() => null);
            if (data && Array.isArray(data.departures)) {
              setTimetableDepartures(data.departures);
            } else {
              setTimetableDepartures([]);
            }
          } else {
            setTimetableDepartures([]);
          }
        } catch (err) {
          console.error("Error fetching timetable schedule:", err);
          setTimetableDepartures([]);
        } finally {
          setTimetableLoading(false);
        }
      };
      fetchTimetableSchedule();
    }
  }, [isTimetableModalOpen, selectedStop?.id, timetableDate]);

  // Stop panel timetable data fetching effect
  useEffect(() => {
    if (selectedStop && stopPanelTab === 'timetable' && timetableSelectedLine) {
      const fetchLineTimetable = async () => {
        setStopPanelTimetableLoading(true);
        try {
          const isCustomStop = (selectedStop as any).isCustomDummy || (selectedStop as any).isDummy || (customStops && customStops[selectedStop.id]);
          const customLineDeps = generateDynamicDeparturesForStop(selectedStop, customStops, customRoutes, stops, timetableSubTab)
            .filter((d: any) => String(d.lineId || d.routeShortName || d.line || '').trim().toUpperCase() === timetableSelectedLine.toUpperCase());

          if (isCustomStop) {
            setStopPanelTimetableDeps(customLineDeps);
            return;
          }

          const dateStr = getTimetableDateForSubTab(timetableSubTab);
          const targetSId = resolveCleanStopId(selectedStop);
          const res = await fetch(`/api/stoptimes-schedule?stopId=${targetSId}&date=${dateStr}&routeIds=${encodeURIComponent(timetableSelectedLine)}&exact=true`);
          let backendDeps: any[] = [];
          if (res.ok) {
            const data = await res.json().catch(() => null);
            if (data && Array.isArray(data.departures)) {
              backendDeps = data.departures;
            }
          }

          const merged = [...backendDeps];
          const seenKeys = new Set(backendDeps.map((d: any) => `${String(d.routeShortName || d.routeId || '').toUpperCase()}_${(d.departureTime || '').substring(0, 5)}_${normalizeHeadsign(d.stopHeadsign || d.headsign)}`));
          for (const cd of customLineDeps) {
            const key = `${String(cd.routeShortName || cd.routeId || cd.lineId || '').toUpperCase()}_${(cd.departureTime || '').substring(0, 5)}_${normalizeHeadsign(cd.stopHeadsign || cd.headsign)}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              merged.push(cd);
            }
          }
          merged.sort((a, b) => (a.departureTime || '').localeCompare(b.departureTime || ''));
          setStopPanelTimetableDeps(merged);
        } catch (err) {
          console.error("Error fetching line timetable:", err);
          setStopPanelTimetableDeps(prev => prev.length > 0 ? [] : prev);
        } finally {
          setStopPanelTimetableLoading(false);
        }
      };
      fetchLineTimetable();
    } else {
      setStopPanelTimetableDeps(prev => prev.length > 0 ? [] : prev);
    }
  }, [selectedStop?.id, stopPanelTab, timetableSelectedLine, timetableSubTab, customStops, customRoutes, dummyBrigadeControls, stops]);

  // Reset date selection and limits when a new stop is selected
  useEffect(() => {
    setStopDeparturesLimit(50);
    setLoadedDaysCount(1);
    setDeparturesSelectedDate('today');
  }, [selectedStop?.id]);

  // Fetch offline/scheduled departures for selectedStop to prevent fake countdowns and provide full 7-day schedule
  useEffect(() => {
    if (!selectedStop) {
      setSelectedStopOfflineDeps(prev => prev.length > 0 ? [] : prev);
      return;
    }

    const localNow = getLocalTime();
    const dayOfWeek = localNow.getDay(); // 0 is Sunday, 6 is Saturday
    const todayDayType: 'weekday' | 'saturday' | 'sunday' = dayOfWeek === 0 ? 'sunday' : (dayOfWeek === 6 ? 'saturday' : 'weekday');
    const dynamicCustomDeps = generateDynamicDeparturesForStop(selectedStop, customStops, customRoutes, stops, todayDayType);

    const isCustomStop = (selectedStop as any).isCustomDummy || (customStops && customStops[selectedStop.id]);
    if (isCustomStop) {
      setSelectedStopOfflineDeps(dynamicCustomDeps);
      return;
    }

    let isMounted = true;
    const fetchOfflineDeps = async () => {
      setLoadingOfflineDepartures(true);
      try {
        const todayStr = getLocalDateStr();
        const targetSId = resolveCleanStopId(selectedStop);

        let url = `/api/stoptimes-schedule?stopId=${targetSId}&combineSisters=true`;
        if (departuresSelectedDate === 'all_week') {
          url += `&date=${todayStr}&days=7`;
        } else if (departuresSelectedDate === 'today') {
          if (loadedDaysCount > 1) {
            url += `&date=${todayStr}&days=${loadedDaysCount}`;
          } else {
            url += `&date=${todayStr}&days=1`;
          }
        } else {
          // Specific date (e.g. 2026-08-18)
          url += `&date=${departuresSelectedDate}&days=1`;
        }

        const res = await fetch(url);
        if (res.ok && isMounted) {
          const data = await res.json().catch(() => null);
          if (data && Array.isArray(data.departures)) {
            const merged = [...data.departures];
            const seenKeys = new Set(data.departures.map((d: any) => `${String(d.routeShortName || d.routeId || '').toUpperCase()}_${(d.departureTime || '').substring(0, 5)}_${normalizeHeadsign(d.stopHeadsign || d.headsign)}`));
            for (const cd of dynamicCustomDeps) {
              const key = `${String(cd.routeShortName || cd.routeId || cd.lineId || '').toUpperCase()}_${(cd.departureTime || '').substring(0, 5)}_${normalizeHeadsign(cd.stopHeadsign || cd.headsign)}`;
              if (!seenKeys.has(key)) {
                seenKeys.add(key);
                merged.push(cd);
              }
            }
            merged.sort((a, b) => (a.departureTime || '').localeCompare(b.departureTime || ''));
            setSelectedStopOfflineDeps(merged);
            
            const existing = stopDataCacheRef.current[selectedStop.id] || {
              realDepartures: [],
              stopTimetable: [],
              stopTimetableData: null,
              fetchedAt: 0
            };
            stopDataCacheRef.current[selectedStop.id] = {
              ...existing,
              offlineDeps: merged,
              fetchedAt: Date.now()
            };
          } else if (dynamicCustomDeps.length > 0) {
            setSelectedStopOfflineDeps(dynamicCustomDeps);
          }
        } else if (dynamicCustomDeps.length > 0) {
          setSelectedStopOfflineDeps(dynamicCustomDeps);
        }
      } catch (err) {
        console.error("Error fetching selected stop offline deps:", err);
        if (dynamicCustomDeps.length > 0) {
          setSelectedStopOfflineDeps(dynamicCustomDeps);
        }
      } finally {
        if (isMounted) setLoadingOfflineDepartures(false);
      }
    };
    fetchOfflineDeps();
    return () => {
      isMounted = false;
    };
  }, [selectedStop?.id, customStops, customRoutes, stops, departuresSelectedDate, loadedDaysCount]);

  const preloadStopData = (stopInput: any) => {
    if (!stopInput) return;
    const sId = String(typeof stopInput === 'object' ? stopInput.id : stopInput).trim();
    if (!sId) return;

    const cleanId = sId.includes('_') ? sId.split('_')[0] : sId;
    const targetStopId = STOP_ID_MAP[sId] || STOP_ID_MAP[cleanId] || cleanId;

    if (inProgressPreloadsRef.current.has(targetStopId)) {
      return;
    }

    const cached = stopDataCacheRef.current[sId] || stopDataCacheRef.current[targetStopId] || stopDataCacheRef.current[cleanId];
    // Timetable data is valid in memory for 5 minutes (300000ms)
    if (cached && (Date.now() - cached.fetchedAt < 300000)) {
      return;
    }

    inProgressPreloadsRef.current.add(targetStopId);

    fetch(`/api/stop-timetable?stopId=${encodeURIComponent(targetStopId)}&quick=true&exact=true`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) {
          const existing = stopDataCacheRef.current[sId] || stopDataCacheRef.current[targetStopId] || { realDepartures: [], stopTimetable: [], stopTimetableData: null, fetchedAt: 0 };
          const ttData = {
            weekdayDepartures: data.weekdayDepartures || [],
            saturdayDepartures: data.saturdayDepartures || [],
            sundayDepartures: data.sundayDepartures || []
          };
          const updated = {
            ...existing,
            stopTimetable: data.timetable || [],
            stopTimetableData: ttData,
            fetchedAt: Date.now()
          };
          stopDataCacheRef.current[sId] = updated;
          stopDataCacheRef.current[targetStopId] = updated;
          stopDataCacheRef.current[cleanId] = updated;
        }
      })
      .catch(() => {})
      .finally(() => {
        inProgressPreloadsRef.current.delete(targetStopId);
      });
  };

  // Keep favorite stops ALWAYS preloaded in memory cache unconditionally
  useEffect(() => {
    const fetchFavorites = () => {
      try {
        let favList: string[] = [];
        if (favorites && Array.isArray(favorites)) {
          favList = favorites.map(f => String(f));
        }
        const raw = localStorage.getItem('favorite_stops') || localStorage.getItem('ulubione_przystanki') || localStorage.getItem('favoriteStops') || localStorage.getItem('albatrosova_favorites');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((item: any) => {
              const idStr = typeof item === 'object' ? String(item.id || item.stopId) : String(item);
              if (idStr && !favList.includes(idStr)) favList.push(idStr);
            });
          }
        }
        favList.forEach(favId => {
          preloadStopData(favId);
        });
      } catch (err) {
        console.warn('Error preloading favorite stops:', err);
      }
    };

    fetchFavorites();
    const interval = setInterval(fetchFavorites, 30000);
    return () => clearInterval(interval);
  }, [stops, favorites]);

  // Preload schedule timetable data ONLY for stops currently in the map viewport bounds (favorites always loaded)
  useEffect(() => {
    if (!stops) return;
    const allStops = Object.values(stops);

    const favSet = new Set<string>();
    if (favorites && Array.isArray(favorites)) {
      favorites.forEach(f => favSet.add(String(f)));
    }
    try {
      const raw = localStorage.getItem('favorite_stops') || localStorage.getItem('ulubione_przystanki') || localStorage.getItem('favoriteStops') || localStorage.getItem('albatrosova_favorites');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((item: any) => {
            const idStr = typeof item === 'object' ? String(item.id || item.stopId) : String(item);
            if (idStr) favSet.add(idStr);
          });
        }
      }
    } catch (e) {}

    // Preload favorites unconditionally
    allStops.forEach((stop: any) => {
      const sId = String(stop.id);
      const cleanSId = sId.includes('_') ? sId.split('_')[0] : sId;
      if (favSet.has(sId) || favSet.has(cleanSId)) {
        preloadStopData(stop);
      }
    });

    // If map bounds exist, filter stops in viewport, sort by distance to center, and preload top 15 closest
    if (currentBounds) {
      const visibleInViewport = allStops.filter((stop: any) => {
        return currentBounds.contains([stop.lat, stop.lng]);
      });

      const center = currentBounds.getCenter();
      visibleInViewport
        .map((stop: any) => ({
          stop,
          dist: Math.hypot(stop.lat - center.lat, stop.lng - center.lng)
        }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 15)
        .forEach(item => preloadStopData(item.stop));
    }
  }, [currentBounds, stops, favorites]);

  useEffect(() => {
    lastCenteredVehicleIdRef.current = null;
    if (!selectedStop) {
      setRealDepartures(prev => prev.length > 0 ? [] : prev);
      setStopTimetable(prev => prev.length > 0 ? [] : prev);
      setStopTimetableData(prev => prev !== null ? null : prev);
      setRealDeparturesError(null);
      setShareMenuOpen(false);
      setStopPanelTab('departures');
      setSelectedDirectionFilter(null);
      setTimetableSelectedLine(null);
      setTimetableSubTab(getCurrentDayType());
      setTimetableSelectedDeparture(null);
      return;
    }

    setStopPanelTab('departures');
    setSelectedDirectionFilter(null);
    setStopDeparturesLimit(50);
    setLoadedDaysCount(1);
    setTimetableSelectedLine(null);
    setTimetableSubTab(getCurrentDayType());
    setTimetableSelectedDeparture(null);
    setRealDeparturesError(null);
    setShareMenuOpen(false);
    setVisibleDeparturesCount(100);

    const updateCache = (stopId: string, updates: Partial<{ realDepartures: any[], stopTimetable: any[], stopTimetableData: any }>) => {
      const existing = stopDataCacheRef.current[stopId] || {
        realDepartures: [],
        stopTimetable: [],
        stopTimetableData: null,
        fetchedAt: 0
      };
      const updated = {
        ...existing,
        ...updates,
        fetchedAt: Date.now()
      };
      stopDataCacheRef.current[stopId] = updated;
      if (targetStopId) stopDataCacheRef.current[targetStopId] = updated;
      if (cleanId) stopDataCacheRef.current[cleanId] = updated;
    };

    const rawId = String(selectedStop.id || '').trim();
    const cleanId = resolveCleanStopId(selectedStop);
    const targetStopId = (selectedStop as any).dbStopId || (selectedStop as any).stopId || cleanId;

    const fetchRealDepartures = async () => {
      try {
        let deps: any[] = [];

        const isViennaStop = selectedStop.cityName === 'Wiedeń' || selectedStop.cityName === 'Wien' || rawId.startsWith('wien_') || rawId.startsWith('vienna_') || (selectedStop as any).diva || ((selectedStop as any).rbls && (selectedStop as any).rbls.length > 0);
        const isOstravaStop = selectedStop.cityName === 'Ostrawa' || selectedStop.cityName === 'Ostrava' || rawId.startsWith('ost_') || rawId.startsWith('ostrava_');
        if (isViennaStop) {
          const rbls = (selectedStop as any).rbls || ((selectedStop as any).rbl ? [(selectedStop as any).rbl] : []);
          const rblParam = rbls.length > 0 ? `&rbl=${encodeURIComponent(rbls.join(','))}` : '';
          const divaParam = (selectedStop as any).diva ? `&diva=${encodeURIComponent((selectedStop as any).diva)}` : '';
          const stopParam = encodeURIComponent(rawId);
          const nameParam = encodeURIComponent(selectedStop.name || '');
          const resV = await fetch(`/api/vienna/departures?stopId=${stopParam}${rblParam}${divaParam}&name=${nameParam}`).catch(() => null);
          if (resV && resV.ok && (resV.headers.get('content-type') || '').includes('application/json')) {
            const vData = await resV.json().catch(() => null);
            if (vData && Array.isArray(vData.departures)) {
              deps = vData.departures;
            }
          }
        } else if (isOstravaStop) {
          const sCode = (selectedStop as any).stopCode || rawId.replace(/^ost_/, '') || '';
          if (sCode) {
            const resOst = await fetch(`/api/ostrava/departures?stopCode=${encodeURIComponent(sCode)}`).catch(() => null);
            if (resOst && resOst.ok && (resOst.headers.get('content-type') || '').includes('application/json')) {
              const oData = await resOst.json().catch(() => null);
              if (oData && Array.isArray(oData.departures)) {
                deps = oData.departures;
              }
            }
          }
        }
        setRealDepartures(deps);
        updateCache(selectedStop.id, { realDepartures: deps });
      } catch (err: any) {
        console.warn("Could not fetch real departures:", err);
        setRealDeparturesError(err.message || 'Błąd połączenia z API przewoźnika');
      } finally {
        setLoadingRealDepartures(false);
      }
    };

    const fetchStopTimetable = async () => {
      try {
        const isViennaStop = selectedStop.cityName === 'Wiedeń' || selectedStop.cityName === 'Wien' || rawId.startsWith('wien_') || rawId.startsWith('vienna_') || (selectedStop as any).diva || ((selectedStop as any).rbls && (selectedStop as any).rbls.length > 0);
        const isOstravaStop = selectedStop.cityName === 'Ostrawa' || selectedStop.cityName === 'Ostrava' || rawId.startsWith('ost_') || rawId.startsWith('ostrava_');
        if (isViennaStop) {
          const rbls = (selectedStop as any).rbls || ((selectedStop as any).rbl ? [(selectedStop as any).rbl] : []);
          const rblParam = rbls.length > 0 ? `&rbl=${encodeURIComponent(rbls.join(','))}` : '';
          const divaParam = (selectedStop as any).diva ? `&diva=${encodeURIComponent((selectedStop as any).diva)}` : '';
          const stopParam = encodeURIComponent(rawId);
          const nameParam = encodeURIComponent(selectedStop.name || '');
          const resV = await fetch(`/api/vienna/departures?stopId=${stopParam}${rblParam}${divaParam}&name=${nameParam}`).catch(() => null);
          if (resV && resV.ok && (resV.headers.get('content-type') || '').includes('application/json')) {
            const vData = await resV.json().catch(() => null);
            if (vData && Array.isArray(vData.departures) && vData.departures.length > 0) {
              const mappedDeps = vData.departures.map((d: any) => ({
                ...d,
                headsign: d.headsign || d.destination || '',
                routeShortName: d.routeShortName || d.line || '',
                departureTime: d.estimatedTime || d.theoreticalTime || (d.countdown !== undefined ? `${d.countdown} min` : '00:00:00')
              }));
              const ttData = {
                weekdayDepartures: mappedDeps,
                saturdayDepartures: mappedDeps,
                sundayDepartures: mappedDeps,
                todayDepartures: mappedDeps,
                tomorrowDepartures: []
              };
              setStopTimetable(mappedDeps);
              setStopTimetableData(ttData);
              updateCache(selectedStop.id, { stopTimetable: mappedDeps, stopTimetableData: ttData });
              return;
            }
          }
        }
        if (isOstravaStop) {
          const sCode = (selectedStop as any).stopCode || rawId.replace(/^ost_/, '') || '';
          if (sCode) {
            const resOst = await fetch(`/api/ostrava/departures?stopCode=${encodeURIComponent(sCode)}`).catch(() => null);
            if (resOst && resOst.ok && (resOst.headers.get('content-type') || '').includes('application/json')) {
              const oData = await resOst.json().catch(() => null);
              if (oData && Array.isArray(oData.departures)) {
                const mappedDeps = oData.departures.map((d: any) => ({
                  ...d,
                  headsign: d.headsign || d.destination || '',
                  routeShortName: d.routeShortName || d.lineId || '',
                  departureTime: d.departureTime ? `${d.departureTime}:00` : '00:00:00'
                }));
                const ttData = {
                  weekdayDepartures: [],
                  saturdayDepartures: [],
                  sundayDepartures: [],
                  todayDepartures: mappedDeps,
                  tomorrowDepartures: []
                };
                setStopTimetable(mappedDeps);
                setStopTimetableData(ttData);
                updateCache(selectedStop.id, { stopTimetable: mappedDeps, stopTimetableData: ttData });
                return;
              }
            }
          }
        }

        let data: any = null;
        let stoptimesData: any = null;

        const nowLocal = getLocalTime();
        const year = nowLocal.getFullYear();
        const month = String(nowLocal.getMonth() + 1).padStart(2, '0');
        const day = String(nowLocal.getDate()).padStart(2, '0');
        const todayStr = `${year}-${month}-${day}`;

        const tomorrowLocal = new Date(nowLocal.getTime() + 24 * 60 * 60 * 1000);
        const yTom = tomorrowLocal.getFullYear();
        const mTom = String(tomorrowLocal.getMonth() + 1).padStart(2, '0');
        const dTom = String(tomorrowLocal.getDate()).padStart(2, '0');
        const tomorrowStr = `${yTom}-${mTom}-${dTom}`;

        let stoptimesDataToday: any = null;
        let stoptimesDataTomorrow: any = null;

        const stopParam = encodeURIComponent(targetStopId);

        const [resScheduleToday, resScheduleTomorrow, resQuick] = await Promise.all([
          fetch(`/api/stoptimes-schedule?stopId=${stopParam}&date=${todayStr}&combineSisters=true`).catch(() => null),
          fetch(`/api/stoptimes-schedule?stopId=${stopParam}&date=${tomorrowStr}&combineSisters=true`).catch(() => null),
          fetch(`/api/stop-timetable?stopId=${stopParam}&combineSisters=true`).catch(() => null)
        ]);

        if (resScheduleToday && resScheduleToday.ok && (resScheduleToday.headers.get('content-type') || '').includes('application/json')) {
          stoptimesDataToday = await resScheduleToday.json().catch(() => null);
        }
        if (resScheduleTomorrow && resScheduleTomorrow.ok && (resScheduleTomorrow.headers.get('content-type') || '').includes('application/json')) {
          stoptimesDataTomorrow = await resScheduleTomorrow.json().catch(() => null);
        }
        if (resQuick && resQuick.ok && (resQuick.headers.get('content-type') || '').includes('application/json')) {
          data = await resQuick.json().catch(() => null);
        }

        if (!stoptimesDataToday || !Array.isArray(stoptimesDataToday.departures) || stoptimesDataToday.departures.length === 0) {
          const resFallbackToday = await fetch(`/api/stoptimes-schedule?stopId=${stopParam}&date=${todayStr}`).catch(() => null);
          if (resFallbackToday && resFallbackToday.ok && (resFallbackToday.headers.get('content-type') || '').includes('application/json')) {
            stoptimesDataToday = await resFallbackToday.json().catch(() => null);
          }
        }

        if (!data || !data.timetable || data.timetable.length === 0) {
          const resFull = await fetch(`/api/stop-timetable?stopId=${stopParam}`).catch(() => null);
          if (resFull && resFull.ok && (resFull.headers.get('content-type') || '').includes('application/json')) {
            data = await resFull.json().catch(() => null);
          }
        }

        let scheduleTodayDepartures: any[] = [];
        if (stoptimesDataToday && Array.isArray(stoptimesDataToday.departures) && stoptimesDataToday.departures.length > 0) {
          scheduleTodayDepartures = stoptimesDataToday.departures.map((d: any) => ({
            ...d,
            headsign: d.stopHeadsign || d.headsign || '',
            routeShortName: d.routeShortName || d.routeId || '',
            departureTime: d.departureTime ? (d.departureTime.length === 5 ? `${d.departureTime}:00` : d.departureTime) : '00:00:00'
          }));
        }

        let scheduleTomorrowDepartures: any[] = [];
        if (stoptimesDataTomorrow && Array.isArray(stoptimesDataTomorrow.departures) && stoptimesDataTomorrow.departures.length > 0) {
          scheduleTomorrowDepartures = stoptimesDataTomorrow.departures.map((d: any) => ({
            ...d,
            headsign: d.stopHeadsign || d.headsign || '',
            routeShortName: d.routeShortName || d.routeId || '',
            departureTime: d.departureTime ? (d.departureTime.length === 5 ? `${d.departureTime}:00` : d.departureTime) : '00:00:00'
          }));
        }

        const dayOfWeekNow = nowLocal.getDay();
        const isTodayWeekday = dayOfWeekNow >= 1 && dayOfWeekNow <= 5;
        const isTodaySaturday = dayOfWeekNow === 6;
        const isTodaySunday = dayOfWeekNow === 0;

        const dayOfWeekTomorrow = (dayOfWeekNow + 1) % 7;
        const isTomorrowWeekday = dayOfWeekTomorrow >= 1 && dayOfWeekTomorrow <= 5;
        const isTomorrowSaturday = dayOfWeekTomorrow === 6;
        const isTomorrowSunday = dayOfWeekTomorrow === 0;

        const baseW = (data?.weekdayDepartures && data.weekdayDepartures.length > 0) ? data.weekdayDepartures : [];
        const baseS = (data?.saturdayDepartures && data.saturdayDepartures.length > 0) ? data.saturdayDepartures : [];
        const baseU = (data?.sundayDepartures && data.sundayDepartures.length > 0) ? data.sundayDepartures : [];

        const baseToday = isTodayWeekday ? baseW : (isTodaySaturday ? baseS : baseU);
        const baseTomorrow = isTomorrowWeekday ? baseW : (isTomorrowSaturday ? baseS : baseU);

        // Combine all available sources for today into rawTimetable & combinedToday
        const combinedTodayMap = new Map<string, any>();
        const addUniqueToToday = (dep: any) => {
          if (!dep) return;
          const rName = dep.routeShortName || dep.routeId || dep.line || dep.lineId || '';
          const timeStr = (dep.departureTime || dep.departure_time || dep.time || dep.theoreticalTime || '').substring(0, 5);
          const head = normalizeHeadsign(dep.headsign || dep.stopHeadsign || dep.direction || dep.destination);
          if (!rName || !timeStr) return;
          const key = `${rName}_${timeStr}_${head}`;
          if (!combinedTodayMap.has(key)) {
            combinedTodayMap.set(key, dep);
          }
        };

        const dynamicW = generateDynamicDeparturesForStop(selectedStop, customStops, customRoutes, stops, 'weekday');
        const dynamicS = generateDynamicDeparturesForStop(selectedStop, customStops, customRoutes, stops, 'saturday');
        const dynamicU = generateDynamicDeparturesForStop(selectedStop, customStops, customRoutes, stops, 'sunday');
        const dynamicToday = isTodayWeekday ? dynamicW : (isTodaySaturday ? dynamicS : dynamicU);
        const dynamicTomorrow = isTomorrowWeekday ? dynamicW : (isTomorrowSaturday ? dynamicS : dynamicU);

        if (Array.isArray(data?.timetable)) data.timetable.forEach(addUniqueToToday);
        if (Array.isArray(data?.departures)) data.departures.forEach(addUniqueToToday);
        scheduleTodayDepartures.forEach(addUniqueToToday);
        if (Array.isArray(baseToday)) baseToday.forEach(addUniqueToToday);
        dynamicToday.forEach(addUniqueToToday);

        const rawTimetable = Array.from(combinedTodayMap.values());
        const combinedToday = rawTimetable;

        const combinedTomorrow = [...scheduleTomorrowDepartures];
        const seenTom = new Set(
          scheduleTomorrowDepartures.map((d: any) => `${d.routeShortName || d.routeId}_${(d.departureTime || '').substring(0, 5)}_${normalizeHeadsign(d.headsign || d.stopHeadsign || d.direction)}`)
        );
        for (const dep of baseTomorrow) {
          const rName = dep.routeShortName || dep.routeId || '';
          const timeStr = (dep.departureTime || dep.departure_time || dep.time || '').substring(0, 5);
          const head = normalizeHeadsign(dep.headsign || dep.stopHeadsign || dep.direction);
          const key = `${rName}_${timeStr}_${head}`;
          if (!seenTom.has(key)) {
            seenTom.add(key);
            combinedTomorrow.push(dep);
          }
        }
        for (const dep of dynamicTomorrow) {
          const rName = dep.routeShortName || dep.routeId || '';
          const timeStr = (dep.departureTime || dep.departure_time || dep.time || '').substring(0, 5);
          const head = normalizeHeadsign(dep.headsign || dep.stopHeadsign || dep.direction);
          const key = `${rName}_${timeStr}_${head}`;
          if (!seenTom.has(key)) {
            seenTom.add(key);
            combinedTomorrow.push(dep);
          }
        }

        const mergedBaseW = [...baseW];
        dynamicW.forEach(d => { if (!mergedBaseW.some((x: any) => x.id === d.id)) mergedBaseW.push(d); });
        const mergedBaseS = [...baseS];
        dynamicS.forEach(d => { if (!mergedBaseS.some((x: any) => x.id === d.id)) mergedBaseS.push(d); });
        const mergedBaseU = [...baseU];
        dynamicU.forEach(d => { if (!mergedBaseU.some((x: any) => x.id === d.id)) mergedBaseU.push(d); });

        let ttData: any = null;
        if (mergedBaseW.length > 0 || mergedBaseS.length > 0 || mergedBaseU.length > 0 || combinedToday.length > 0 || combinedTomorrow.length > 0) {
          ttData = {
            weekdayDepartures: mergedBaseW,
            saturdayDepartures: mergedBaseS,
            sundayDepartures: mergedBaseU,
            todayDepartures: combinedToday,
            tomorrowDepartures: combinedTomorrow
          };
        }

        setStopTimetable(rawTimetable);
        setStopTimetableData(ttData);
        updateCache(selectedStop.id, {
          stopTimetable: rawTimetable,
          stopTimetableData: ttData
        });
      } catch (err) {
        console.error("Error fetching stop timetable:", err);
      } finally {
        setLoadingStopTimetable(false);
      }
    };

    // First check cache and preloaded map
    const cached = stopDataCacheRef.current[selectedStop.id] || stopDataCacheRef.current[targetStopId] || stopDataCacheRef.current[cleanId];
    const preloaded = allDeparturesMapRef.current[selectedStop.id] || allDeparturesMapRef.current[targetStopId] || allDeparturesMapRef.current[cleanId];

    if (cached && cached.stopTimetableData && (Date.now() - cached.fetchedAt < 300000)) {
      setRealDepartures(cached.realDepartures || []);
      setStopTimetable(cached.stopTimetable || []);
      setStopTimetableData(cached.stopTimetableData);
      setLoadingRealDepartures(false);
      setLoadingStopTimetable(false);
      fetchRealDepartures();
    } else {
      if (cached) {
        setRealDepartures(cached.realDepartures || []);
        setStopTimetable(cached.stopTimetable || []);
        setStopTimetableData(cached.stopTimetableData || null);
      } else if (preloaded) {
        setRealDepartures(preloaded);
      } else {
        setRealDepartures([]);
        setStopTimetable([]);
        setStopTimetableData(null);
      }
      setLoadingRealDepartures(!cached);
      setLoadingStopTimetable(!cached?.stopTimetableData);
      fetchRealDepartures();
      fetchStopTimetable();
    }

    // Refresh departures list every 15 seconds for real-time precision!
    const interval = setInterval(fetchRealDepartures, 15000);
    return () => clearInterval(interval);
  }, [selectedStop?.id]);

  // Helper to extract first 3 letters of destination formatted cleanly
  const getShortDest = (dest: string) => {
    if (!dest) return '---';
    const clean = dest.toUpperCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/Ł/g, 'L').replace(/Ó/g, 'O').replace(/Ś/g, 'S')
      .replace(/Ą/g, 'A').replace(/Ę/g, 'E').replace(/Ć/g, 'C')
      .replace(/Ń/g, 'N').replace(/Ź/g, 'Z').replace(/Ż/g, 'Z')
      .replace(/[^A-Z]/g, '');
    return clean.substring(0, 3);
  };

  // Fetch real-time timetable for the custom panel of the selected vehicle's stops
  useEffect(() => {
    if (!timetableStop || !selectedVehicle) {
      setRealTimetableDepartures(null);
      return;
    }

    setIsLoadingRealTimetable(true);
    let active = true;

    const loadTimetable = async () => {
      try {
        const rawSId = String(timetableStop.id || '');
        const cleanSId = rawSId.includes('_') ? rawSId.split('_')[0] : rawSId;
        const targetSId = STOP_ID_MAP[rawSId] || STOP_ID_MAP[cleanSId] || cleanSId;
        let res = await fetch(`/api/stop-timetable?stopId=${encodeURIComponent(targetSId)}&routeIds=${encodeURIComponent(selectedVehicle.lineId)}&quick=true&exact=true`);
        let data = res.ok ? await res.json() : null;
        let deps = data?.departures || data?.timetable || [];

        if (deps.length === 0) {
          res = await fetch(`/api/stop-timetable?stopId=${encodeURIComponent(targetSId)}&routeIds=${encodeURIComponent(selectedVehicle.lineId)}&exact=true`);
          data = res.ok ? await res.json() : null;
          deps = data?.departures || data?.timetable || [];
        }

        if (!active) return;
        const lineName = String(selectedVehicle.lineId);
        const filtered = deps.filter((d: any) => {
          const routeId = String(d.routeId || d.routeShortName || '');
          return routeId.trim() === lineName.trim() || routeId.trim().toUpperCase() === lineName.trim().toUpperCase();
        });

        const vDirName = getVehicleDirectionName(selectedVehicle, language);
        if (vDirName && vDirName !== 'Nieznany' && vDirName !== 'Neznámý' && vDirName !== 'Unknown') {
          const vDir = normalizeHeadsign(vDirName);
          const filteredByVariant = filtered.filter((d: any) => {
            const dDir = normalizeHeadsign(d.headsign || d.direction || '');
            if (!vDir || !dDir) return true;
            return dDir === vDir || dDir.includes(vDir) || vDir.includes(dDir);
          });
          setRealTimetableDepartures(filteredByVariant.length > 0 ? filteredByVariant : (filtered.length > 0 ? filtered : deps));
        } else {
          setRealTimetableDepartures(filtered.length > 0 ? filtered : deps);
        }
      } catch (err) {
        console.error('Error fetching stop timetable in livemap:', err);
        if (active) setRealTimetableDepartures([]);
      } finally {
        if (active) setIsLoadingRealTimetable(false);
      }
    };

    loadTimetable();

    return () => {
      active = false;
    };
  }, [timetableStop, selectedVehicle]);

  // Compute the timetable grid board dynamically for the selected vehicle stops
  const timetableGrid = useMemo(() => {
    if (realTimetableDepartures && realTimetableDepartures.length > 0) {
      const days = {
        weekday: [] as { hour: number; minutes: number[] }[],
        saturday: [] as { hour: number; minutes: number[] }[],
        sunday: [] as { hour: number; minutes: number[] }[]
      };

      let sourceDeps = realTimetableDepartures;
      if (timetableStop) {
        sourceDeps = sourceDeps.filter(d => {
          const dir = String(d.headsign || d.direction || d.stopHeadsign || '').toLowerCase();
          if (dir.includes('przyjazd') || dir.includes('arrival')) {
            return false;
          }
          if (isSameTerminal(dir, timetableStop.name || '')) {
            return false;
          }
          return true;
        });
      }

      const weekdayDepartures = sourceDeps.filter(d => {
        const sId = String(d.serviceId || d.dayType || '').toUpperCase();
        return !sId.includes('_S') && !sId.includes('_N') && !sId.includes('SOB') && !sId.includes('NIE') && !sId.includes('SAT') && !sId.includes('SUN');
      });
      const saturdayDepartures = sourceDeps.filter(d => {
        const sId = String(d.serviceId || d.dayType || '').toUpperCase();
        return sId.includes('_S') || sId.includes('SOB') || sId.includes('SAT');
      });
      const sundayDepartures = sourceDeps.filter(d => {
        const sId = String(d.serviceId || d.dayType || '').toUpperCase();
        return sId.includes('_N') || sId.includes('NIE') || sId.includes('SUN');
      });

      const buildHours = (deps: any[]) => {
        const hoursMap: Record<number, number[]> = {};
        for (let h = 0; h <= 23; h++) {
          hoursMap[h] = [];
        }
        deps.forEach(d => {
          const parts = d.departureTime.split(':');
          const h = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10);
          if (!isNaN(h) && !isNaN(m) && h >= 0 && h <= 23) {
            if (!hoursMap[h].includes(m)) {
              hoursMap[h].push(m);
            }
          }
        });
        return Object.entries(hoursMap).map(([hStr, mins]) => ({
          hour: parseInt(hStr, 10),
          minutes: mins.sort((a, b) => a - b)
        })).sort((a, b) => {
          const normalA = a.hour < 4 ? a.hour + 24 : a.hour;
          const normalB = b.hour < 4 ? b.hour + 24 : b.hour;
          return normalA - normalB;
        });
      };

      days.weekday = buildHours(weekdayDepartures);
      days.saturday = buildHours(saturdayDepartures);
      days.sunday = buildHours(sundayDepartures);

      return days;
    }

    if (!timetableStop) return null;
    
    const stopId = timetableStop.id;
    const lineName = selectedVehicle?.lineId || '5';
    const hash = stopId.split('').reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0) + parseInt(lineName || '0');
    
    const interval = (hash % 8) + 12; // 12-20 minutes frequency
    const offset = hash % 10; // offset minute

    const days = {
      weekday: [] as { hour: number; minutes: number[] }[],
      saturday: [] as { hour: number; minutes: number[] }[],
      sunday: [] as { hour: number; minutes: number[] }[]
    };

    // Weekdays timetable
    for (let hour = 4; hour <= 23; hour++) {
      const minutes: number[] = [];
      let min = (offset + (hour * 7)) % interval;
      while (min < 60) {
        minutes.push(min);
        min += interval;
      }
      days.weekday.push({ hour, minutes: minutes.sort((a,b) => a-b) });
    }

    // Saturday timetable
    const satInterval = interval + 6;
    const satOffset = (offset + 3) % satInterval;
    for (let hour = 4; hour <= 23; hour++) {
      const minutes: number[] = [];
      let min = (satOffset + (hour * 5)) % satInterval;
      while (min < 60) {
        minutes.push(min);
        min += satInterval;
      }
      days.saturday.push({ hour, minutes: minutes.sort((a,b) => a-b) });
    }

    // Sunday timetable
    const sunInterval = interval + 10;
    const sunOffset = (offset + 5) % sunInterval;
    for (let hour = 4; hour <= 23; hour++) {
      const minutes: number[] = [];
      let min = (sunOffset + (hour * 4)) % sunInterval;
      while (min < 60) {
        minutes.push(min);
        min += sunInterval;
      }
      days.sunday.push({ hour, minutes: minutes.sort((a,b) => a-b) });
    }

    return days;
  }, [realTimetableDepartures, timetableStop, selectedVehicle, hideArrivalsAtTerminalStops]);

  // Selected tracked lines for each favorite stop (supports tracking multiple lines!)
  const [selectedLinesForStop, setSelectedLinesForStop] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem('albatrosova_favorite_stop_lines');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  // Automatically persist selected tracked lines to localStorage
  useEffect(() => {
    localStorage.setItem('albatrosova_favorite_stop_lines', JSON.stringify(selectedLinesForStop));
  }, [selectedLinesForStop]);

  // Geolocation state for user's location
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const [gpsPermission, setGpsPermission] = useState<'prompt' | 'granted' | 'denied' | 'unavailable'>(
    typeof navigator !== 'undefined' && !navigator.geolocation ? 'unavailable' : 'prompt'
  );
  const [trackingUser, setTrackingUser] = useState<boolean>(false);
  const gpsWatchIdRef = useRef<number | null>(null);

  // Auto-center map on user's location if tracking is active (and no vehicle is followed)
  useEffect(() => {
    if (trackingUser && userLocation && mapRef.current) {
      if (selectedVehicleId || selectedVehicle || trackedVehicleFromStopPanel || isFollowingRef.current) {
        setTrackingUser(false);
        return;
      }
      const currentZoom = mapRef.current.getZoom();
      const targetZoom = Math.max(16, currentZoom);
      mapRef.current.setView(userLocation, targetZoom, { animate: true });
    }
  }, [userLocation, trackingUser, selectedVehicleId, selectedVehicle, trackedVehicleFromStopPanel]);

  // Clean up geolocation watch on unmount
  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  const handleGpsClick = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      alert(language === 'pl' ? 'GPS jest niedostępny na tym urządzeniu.' : 'GPS is unavailable on this device.');
      return;
    }

    // If already tracking, turn it off and clear the watch
    if (trackingUser) {
      setTrackingUser(false);
      if (gpsWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      return;
    }

    const onGpsSuccess = (position: GeolocationPosition) => {
      const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
      setUserLocation(coords);
      setGpsPermission('granted');
      setTrackingUser(true);
      if (mapRef.current) {
        const currentZoom = mapRef.current.getZoom();
        const targetZoom = Math.max(16, currentZoom);
        mapRef.current.flyTo(coords, targetZoom, { animate: true });
      }
    };

    const onGpsError = (err: GeolocationPositionError) => {
      console.warn("Geolocation access error:", err);
      setGpsPermission('denied');
      if (err.code === err.PERMISSION_DENIED) {
        alert(language === 'pl' ? 'Zablokowano dostęp do lokalizacji. Zezwól na dostęp w ustawieniach przeglądarki.' : 'Location access was denied. Please allow location access in your browser settings.');
      } else {
        alert(language === 'pl' ? 'Nie udało się pobrać lokalizacji.' : 'Failed to retrieve location.');
      }
      setTrackingUser(false);
      if (gpsWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };

    // Try to request position immediately
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onGpsSuccess(pos);
        // Start watching position for live tracking updates
        if (gpsWatchIdRef.current === null) {
          gpsWatchIdRef.current = navigator.geolocation.watchPosition(
            (watchPos) => {
              setUserLocation([watchPos.coords.latitude, watchPos.coords.longitude]);
              setGpsPermission('granted');
            },
            (watchErr) => {
              console.warn("Live GPS watch update error:", watchErr);
            },
            { enableHighAccuracy: true }
          );
        }
      },
      onGpsError,
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Update user location marker
  useEffect(() => {
    if (!mapRef.current || !userLocation) return;
    
    const userIcon = L.divIcon({
      className: 'custom-user-icon',
      html: `
        <div class="relative flex items-center justify-center w-8 h-8">
          <div class="absolute h-8 w-8 rounded-full bg-blue-600/35 animate-ping"></div>
          <div class="h-4.5 w-4.5 rounded-full border-2 border-white bg-blue-800 shadow-2xl ring-2 ring-blue-950/50 animate-pulse"></div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    if (userMarkerRef.current && (userMarkerRef.current as any)._map && (userMarkerRef.current as any)._icon) {
      try {
        userMarkerRef.current.setLatLng(userLocation);
        userMarkerRef.current.setIcon(userIcon);
        userMarkerRef.current.setZIndexOffset(100000);
      } catch (e) {
        console.warn("Failed to update userMarker position:", e);
      }
    } else {
      if (userMarkerRef.current) {
        try {
          userMarkerRef.current.remove();
        } catch (e) {}
      }
      if (mapRef.current) {
        userMarkerRef.current = L.marker(userLocation, { icon: userIcon, zIndexOffset: 100000 }).addTo(mapRef.current);
      }
    }
  }, [userLocation]);

  // Haversine formula to calculate distance in meters
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371000; // Radius of the Earth in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // Heuristic to calculate which stop the vehicle is currently approaching
  const getApproachingStopIndex = (vLat: number, vLng: number, stopsList: any[], delay: number = 0): number => {
    if (stopsList.length === 0) return 0;
    if (stopsList.length === 1) return 0;

    const now = getLocalTime();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    let closestIdx = 0;
    let minScore = Infinity;

    stopsList.forEach((st, idx) => {
      const d = calculateDistance(vLat, vLng, st.lat, st.lng);
      
      // Time-gated heuristic: if stop has a scheduled time, calculate time difference
      const timePart = st.departureTime || st.arrivalTime;
      let timePenalty = 0;
      if (timePart) {
        try {
          const [sh, sm] = timePart.split(':').map(Number);
          const schedMin = sh * 60 + sm;
          const actualSchedMin = schedMin + delay;
          
          let diff = Math.abs(actualSchedMin - nowMin);
          if (diff > 12 * 60) {
            // Handle midnight wrap-around
            diff = 24 * 60 - diff;
          }
          
          // If the stop is more than 30 minutes away from the predicted time, penalize it heavily.
          // For every minute of difference beyond 15 minutes, add 500 meters of penalty.
          if (diff > 15) {
            timePenalty = (diff - 15) * 500;
          }
        } catch (e) {}
      }

      const score = d + timePenalty;
      if (score < minScore) {
        minScore = score;
        closestIdx = idx;
      }
    });

    if (closestIdx === stopsList.length - 1) {
      return closestIdx;
    }

    const A = stopsList[closestIdx];
    const B = stopsList[closestIdx + 1];

    const abLat = B.lat - A.lat;
    const abLng = B.lng - A.lng;
    const apLat = vLat - A.lat;
    const apLng = vLng - A.lng;

    const abLenSq = abLat * abLat + abLng * abLng;
    if (abLenSq > 0) {
      const t = (apLat * abLat + apLng * abLng) / abLenSq;
      const distToA = calculateDistance(vLat, vLng, A.lat, A.lng);
      
      // If t is positive, it means the vehicle is moving along the segment A -> B (past A).
      // If distToA > 45 meters, it has safely departed stop A.
      if (t > 0.02 && distToA > 45) {
        return closestIdx + 1;
      }
    }

    return closestIdx;
  };

  // Dynamic closest stop tracking for auto-scrolling
  const closestStopId = useMemo(() => {
    if (!selectedVehicle) return null;
    const latest = effectiveVehicles.find(v => v.id === selectedVehicle.id) || selectedVehicle;
    
    if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
      const stopsList = selectedCourse.stops;
      const approachingIdx = getApproachingStopIndex(latest.lat, latest.lng, stopsList, latest.delayMinutes);
      return stopsList[approachingIdx]?.id || null;
    }

    const targetRouteId = String(latest.lineId);
    const line = LINES[targetRouteId];
    if (!line) return null;
    
    let targetTripId = latest.tripId ? String(latest.tripId) : '';
    if (String(latest.lineId) === targetRouteId) {
      const vehicleDirName = (latest.direction || '').toLowerCase().trim();
      if ((!targetTripId || !line.tripStops?.[targetTripId]) && line.tripHeadsigns && vehicleDirName) {
        const foundId = Object.keys(line.tripHeadsigns).find(tId => {
          const h = line.tripHeadsigns![tId].toLowerCase().trim();
          return h.includes(vehicleDirName) || vehicleDirName.includes(h);
        });
        if (foundId) {
          targetTripId = foundId;
        }
      }
    }
    const lineStops = (targetTripId && line.tripStops && line.tripStops[targetTripId])
      ? line.tripStops[targetTripId]
      : (line.stops || []);
    
    let stopsList = lineStops.map(id => getStopObject(id, stops, customStops)).filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
    
    let usedTripStops = false;
    if (targetTripId && line.tripStops && line.tripStops[targetTripId]) {
      usedTripStops = true;
      let shouldReverseStops = false;
      if ((line as any).tripDirections && (line as any).tripDirections[targetTripId] !== undefined) {
        const dir = (line as any).tripDirections[targetTripId];
        if (dir === 1 && latest.direction) {
          const firstStopName = stopsList[0]?.name?.toLowerCase().trim() || '';
          const lastStopName = stopsList[stopsList.length - 1]?.name?.toLowerCase().trim() || '';
          const vehicleDirName = latest.direction.toLowerCase().trim();
          if (firstStopName.includes(vehicleDirName) && !lastStopName.includes(vehicleDirName)) {
            shouldReverseStops = true;
          }
        }
      }
      if (shouldReverseStops) {
        stopsList = stopsList.slice().reverse();
      }
    } else if (!usedTripStops) {
      if (latest.movingForward === false) {
        stopsList = stopsList.slice().reverse();
      }
    }
    
    const approachingIdx = getApproachingStopIndex(latest.lat, latest.lng, stopsList, latest.delayMinutes);
    return stopsList[approachingIdx]?.id || null;
  }, [vehicles, selectedVehicle, selectedCourse, stops]);

  // Scroll active stop into view in selected vehicle's list when closestStopId or schedule loading changes
  useEffect(() => {
    if (isUserInteractingWithStopsSeqRef.current) {
      return; // Bypassed because user is actively scrolling/interacting
    }
    if (selectedVehicle && closestStopId && !isRouteLoading) {
      const scrollKey = `${selectedVehicle.id}_${closestStopId}`;
      if (lastScrolledVehicleActiveStopRef.current === scrollKey) {
        return; // Already scrolled
      }

      const activeElemId = `veh-stop-${selectedVehicle.id}-active`;
      const scrollContainerId = `stops-seq-scroll-${selectedVehicle.id}`;
      
      const doScroll = () => {
        if (isUserInteractingWithStopsSeqRef.current) {
          return false;
        }
        const container = document.getElementById(scrollContainerId);
        const activeElem = document.getElementById(activeElemId);
        if (container && activeElem) {
          const containerRect = container.getBoundingClientRect();
          const activeRect = activeElem.getBoundingClientRect();
          if (horizontalScheduleLayout) {
            const relativeLeft = activeRect.left - containerRect.left + container.scrollLeft;
            const targetScrollLeft = relativeLeft - (containerRect.width / 2) + (activeRect.width / 2);
            container.scrollTo({
              left: targetScrollLeft,
              behavior: 'smooth'
            });
          } else {
            const relativeTop = activeRect.top - containerRect.top + container.scrollTop;
            const targetScrollTop = relativeTop - (containerRect.height / 2) + (activeRect.height / 2);
            container.scrollTo({
              top: targetScrollTop,
              behavior: 'smooth'
            });
          }
          lastScrolledVehicleActiveStopRef.current = scrollKey;
          return true;
        }
        return false;
      };

      if (!doScroll()) {
        const timers = [50, 150, 300, 600, 1000].map(ms => setTimeout(doScroll, ms));
        return () => timers.forEach(clearTimeout);
      }
    }
  }, [selectedVehicle?.id, closestStopId, isRouteLoading, loadingBrigadeSchedule, vehicleSubPage, horizontalScheduleLayout]);

  // Reset scroll tracker and user interaction flag when selectedVehicleId changes
  useEffect(() => {
    isUserInteractingWithStopsSeqRef.current = false;
    lastScrolledVehicleActiveStopRef.current = null;
  }, [selectedVehicleId]);

  const toggleFavorite = (stopId: string) => {
    setFavorites(prev => {
      const next = prev.includes(stopId)
        ? prev.filter(id => id !== stopId)
        : [...prev, stopId];
      localStorage.setItem('albatrosova_favorites', JSON.stringify(next));
      return next;
    });
  };

  const toggleFavoriteLine = (lineId: string) => {
    setFavoriteLines(prev => {
      const next = prev.includes(lineId)
        ? prev.filter(id => id !== lineId)
        : [...prev, lineId];
      localStorage.setItem('albatrosova_favorite_lines', JSON.stringify(next));
      return next;
    });
  };

  const toggleFavoriteVehicle = (sideNumber: string) => {
    setFavoriteVehicles(prev => {
      const next = prev.includes(sideNumber)
        ? prev.filter(num => num !== sideNumber)
        : [...prev, sideNumber];
      localStorage.setItem('albatrosova_favorite_vehicles', JSON.stringify(next));
      return next;
    });
  };

  const stopsList = useMemo(() => {
    const result: Record<string, TransitStop> = {};
    Object.entries(stops || {}).forEach(([id, stop]) => {
      if (hiddenStops.includes(String(id).trim())) return;
      result[id] = stop;
    });

    if (customStops) {
      Object.values(customStops).forEach(cs => {
        if (cs && cs.id && cs.lat && cs.lng) {
          const existing = result[cs.id] || (stops && stops[cs.id]);
          result[cs.id] = {
            ...(existing || {}),
            id: cs.id,
            name: cs.name,
            lat: cs.lat,
            lng: cs.lng,
            stopCode: cs.stopCode || '10',
            onDemand: cs.onDemand,
            isCustomDummy: true,
            showOnMap: cs.showOnMap !== false,
            color: cs.color,
            lines: cs.lines,
            departures: cs.departures,
            vehicleEmoji: cs.vehicleEmoji,
            stopDirection: existing?.stopDirection !== undefined ? existing.stopDirection : (cs as any).stopDirection,
          } as any;
        }
      });
    }

    return result;
  }, [stops, hiddenStops, customStops]);

  const calculateStopAngle = useCallback((stop: any) => {
    if (stop.stopDirection !== undefined && stop.stopDirection !== null && !isNaN(stop.stopDirection)) {
      return { angle: stop.stopDirection, hasDirection: true };
    }

    let sumDx = 0;
    let sumDy = 0;
    let count = 0;
    const stopLines = getLinesForStop(stop.id, stop.name);

    stopLines.forEach(lId => {
      const line = LINES[lId];
      if (line) {
        let lineSumDx = 0;
        let lineSumDy = 0;
        let lineTripCount = 0;

        if (line.tripStops) {
          Object.values(line.tripStops).forEach((tripStopIds: any) => {
            const idx = tripStopIds.indexOf(stop.id);
            if (idx !== -1) {
              let targetStop = null;
              let isForward = true;

              // 1. Try to find a target stop forward that is at least 15 meters away
              for (let f = idx + 1; f < tripStopIds.length; f++) {
                const candidateId = tripStopIds[f];
                const candidateStop = stopsList[candidateId] ;
                if (candidateStop) {
                  const dLat = (candidateStop.lat - stop.lat) * 111000;
                  const dLng = (candidateStop.lng - stop.lng) * 65000;
                  const dist = Math.sqrt(dLat * dLat + dLng * dLng);
                  if (dist >= 15) {
                    targetStop = candidateStop;
                    isForward = true;
                    break;
                  }
                }
              }

              // 2. If no forward stop is far enough, try backward
              if (!targetStop) {
                for (let b = idx - 1; b >= 0; b--) {
                  const candidateId = tripStopIds[b];
                  const candidateStop = stopsList[candidateId] ;
                  if (candidateStop) {
                    const dLat = (candidateStop.lat - stop.lat) * 111000;
                    const dLng = (candidateStop.lng - stop.lng) * 65000;
                    const dist = Math.sqrt(dLat * dLat + dLng * dLng);
                    if (dist >= 15) {
                      targetStop = candidateStop;
                      isForward = false;
                      break;
                    }
                  }
                }
              }

              // 3. Fallback: use immediate next or previous
              if (!targetStop) {
                if (idx < tripStopIds.length - 1) {
                  const candidateId = tripStopIds[idx + 1];
                  targetStop = stopsList[candidateId] ;
                  isForward = true;
                } else if (idx > 0) {
                  const candidateId = tripStopIds[idx - 1];
                  targetStop = stopsList[candidateId] ;
                  isForward = false;
                }
              }

              if (targetStop) {
                let dx = targetStop.lng - stop.lng;
                let dy = targetStop.lat - stop.lat;
                if (!isForward) {
                  dx = -dx;
                  dy = -dy;
                }
                const len = Math.sqrt(dx * dx + dy * dy);
                if (len > 0) {
                  lineSumDx += dx / len;
                  lineSumDy += dy / len;
                  lineTripCount++;
                }
              }
            }
          });
        }

        if (lineTripCount > 0) {
          sumDx += lineSumDx / lineTripCount;
          sumDy += lineSumDy / lineTripCount;
          count++;
        } else if (line.path) {
          const dir = getLineDirectionAtStop(stop.lat, stop.lng, line.path);
          if (dir) {
            sumDx += dir.dx;
            sumDy += dir.dy;
            count++;
          }
        }
      }
    });

    let angle = 0;
    let hasDirection = false;
    if (count > 0) {
      const avgDx = sumDx / count;
      const avgDy = sumDy / count;
      if (Math.abs(avgDx) > 1e-5 || Math.abs(avgDy) > 1e-5) {
        angle = 90 - Math.atan2(avgDy, avgDx) * (180 / Math.PI);
        hasDirection = true;
      }
    }

    return { angle, hasDirection };
  }, [stopsList]);

  // Multi-marker selection click handler
  const handleMarkerProximityClick = (
    lat: number,
    lng: number,
    clickedItem: { type: 'stop' | 'vehicle'; item: any }
  ) => {
    setFollowing(false);

    // API Diagnostics interceptor
    if (apiDiagnosticsEnabled) {
      if (clickedItem.type === 'vehicle') {
        const v = clickedItem.item;
        setApiDiagnosticsData({
          isOpen: true,
          type: 'vehicle',
          title: `Pojazd #${v.sideNumber || v.id} (Linia ${v.lineId || v.line || '?'})`,
          subtitle: `${v.carrier || v.operator || selectedCity} • ${v.model || v.vehicleType || ''}`,
          item: v,
          city: v.cityName || selectedCity,
          timestamp: new Date().toISOString()
        });
        return;
      } else if (clickedItem.type === 'stop') {
        const st = clickedItem.item;
        setApiDiagnosticsData({
          isOpen: true,
          type: 'stop',
          title: `Przystanek: ${st.name || st.stopName || st.id} (ID: ${st.id})`,
          subtitle: `Kod: ${st.stopCode || st.code || 'N/A'} • Strefa: ${st.zone || st.zoneId || 'N/A'} • ${selectedCity}`,
          item: st,
          city: st.cityName || selectedCity,
          timestamp: new Date().toISOString()
        });
        return;
      }
    }

    const map = mapRef.current;
    const clickPoint = map ? map.latLngToContainerPoint([lat, lng]) : null;

    const isNearby = (itemLat: number, itemLng: number) => {
      if (map && clickPoint) {
        const itemPoint = map.latLngToContainerPoint([itemLat, itemLng]);
        const dx = clickPoint.x - itemPoint.x;
        const dy = clickPoint.y - itemPoint.y;
        const pixelDist = Math.sqrt(dx * dx + dy * dy);
        // Visual overlap (within 18 pixels on screen) OR physical proximity (within 8 meters in real life)
        return pixelDist <= 18 || calculateDistance(lat, lng, itemLat, itemLng) <= 8;
      }
      return calculateDistance(lat, lng, itemLat, itemLng) <= 8;
    };

    // Filter nearby stops ONLY from currently visible stops on the map
    const showStops = zoom >= 15 || Boolean(selectedStop);
    const favSet = new Set<string>();
    if (favorites && Array.isArray(favorites)) {
      favorites.forEach(f => favSet.add(String(f)));
    }
    const visibleStopsList = Object.values(stopsList).filter(st => {
      if (!st) return false;
      if ((st as any).isCustomDummy && (st as any).showOnMap === false) return false;
      const sId = String(st.id);
      const cleanSId = sId.includes('_') ? sId.split('_')[0] : sId;
      const isSelected = selectedStop?.id === st.id;
      const isFav = favSet.has(sId) || favSet.has(cleanSId);

      if (isSelected || isFav) return true;
      if (!showStops) return false;
      if (currentBounds && !currentBounds.contains([st.lat, st.lng])) return false;
      return true;
    });

    const nearbyStops = visibleStopsList.filter(st => isNearby(st.lat, st.lng));

    // Filter nearby vehicles ONLY from currently active/visible vehicles on the map
    let activeVehicles = selectedLineId
      ? effectiveVehicles.filter(v => v.lineId === selectedLineId)
      : effectiveVehicles;

    if (selectedStop) {
      const stopVehicleIds = new Set(
        departures.map(d => d.matchingVehicle?.id).filter(Boolean)
      );
      activeVehicles = activeVehicles.filter(v =>
        stopVehicleIds.has(v.id) || (trackedVehicleFromStopPanel && v.id === trackedVehicleFromStopPanel.id)
      );
    }
    if (filterVehicleType === 'tram') {
      activeVehicles = activeVehicles.filter(v => v.type === 'tram' || v.type === 'metro');
    } else if (filterVehicleType === 'bus') {
      activeVehicles = activeVehicles.filter(v => v.type === 'bus');
    }
    if (filterSearchQuery.trim()) {
      const q = filterSearchQuery.toLowerCase().trim();
      activeVehicles = activeVehicles.filter(v => {
        const lineName = LINES[v.lineId]?.name || v.lineId;
        return lineName.toLowerCase().includes(q) || v.model.toLowerCase().includes(q) || v.sideNumber.toLowerCase().includes(q);
      });
    }
    if (lineChips.length > 0) {
      activeVehicles = activeVehicles.filter(v => {
        const lineName = (LINES[v.lineId]?.name || v.lineId).toLowerCase();
        return lineChips.some(chip => {
          const c = chip.toLowerCase().trim();
          return v.lineId.toLowerCase() === c || lineName === c;
        });
      });
    }
    if (filterVehicleModel !== 'all') {
      activeVehicles = activeVehicles.filter(v => v.model === filterVehicleModel);
    }
    if (filterStatusState !== 'all') {
      activeVehicles = activeVehicles.filter(v => v.statusState === filterStatusState);
    }
    if (mainButtonConfig?.customVehicleFilterActive) {
      activeVehicles = activeVehicles.filter(v => isVehicleMatchedByEyeFilter(v));
    }
    if (showOnlySelectedVehicle && selectedVehicleId) {
      activeVehicles = activeVehicles.filter(v => v.id === selectedVehicleId);
    }

    const nearbyVehicles = activeVehicles.filter(v => isNearby(v.lat, v.lng));

    const items: any[] = [];
    const seenStops = new Set<string>();
    const seenVehicles = new Set<string>();

    // Always put the explicitly clicked item first to guarantee its presence and priority
    if (clickedItem.type === 'stop') {
      const st = clickedItem.item;
      seenStops.add(st.id);
      items.push({
        type: 'stop',
        id: st.id,
        name: st.name,
        stopCode: st.stopCode,
        onDemand: st.onDemand,
        lat: st.lat,
        lng: st.lng,
        item: st
      });
    } else {
      const v = clickedItem.item;
      seenVehicles.add(v.id);
      items.push({
        type: 'vehicle',
        id: v.id,
        name: `${v.lineId} ${getVehicleDirectionName(v, language)}`.trim(),
        lat: v.lat,
        lng: v.lng,
        item: v
      });
    }

    // Add other nearby stops
    nearbyStops.forEach(st => {
      if (!seenStops.has(st.id)) {
        seenStops.add(st.id);
        items.push({
          type: 'stop',
          id: st.id,
          name: st.name,
          stopCode: st.stopCode,
          onDemand: st.onDemand,
          lat: st.lat,
          lng: st.lng,
          item: st
        });
      }
    });

    // Add other nearby vehicles
    nearbyVehicles.forEach(v => {
      if (!seenVehicles.has(v.id)) {
        seenVehicles.add(v.id);
        items.push({
          type: 'vehicle',
          id: v.id,
          name: `${v.lineId} ${getVehicleDirectionName(v, language)}`.trim(),
          lat: v.lat,
          lng: v.lng,
          item: v
        });
      }
    });

    // Direct vehicle click action: Always open vehicle panel and close stop panel
    if (clickedItem.type === 'vehicle') {
      const vehicle = clickedItem.item;
      const isOfflineNoGps = Boolean(
        vehicle.isOffline ||
        (vehicle as any).isNoGps ||
        (vehicle as any).isGpsOffline ||
        vehicle.id === 'offline-course' ||
        vehicle.direction === 'Pojazd nie nadaje GPS w tym momencie'
      );
      const isDummy = Boolean(
        vehicle.isDummy ||
        vehicle.isSimulated ||
        String(vehicle.id || '').startsWith('dummy') ||
        String(vehicle.id || '').startsWith('sim_')
      );

      if (isOfflineNoGps && !isDummy) {
        setFollowing(false);
      } else {
        setFollowing(true);
      }
      userPannedAwayRef.current = false;
      setScrolledStopId(null);
      onSelectStop?.(null);
      setVehicleSubPage('route');
      setSelectedVehicle(vehicle);
      onSelectVehicleId?.(vehicle.id);
      if (mapRef.current && vehicle.lat && vehicle.lng && (!isOfflineNoGps || isDummy)) {
        const currentZoom = Math.max(mapRef.current.getZoom(), 15);
        const offsetCoords = getOffsetLatLng(vehicle.lat, vehicle.lng, panelHeight / 2, currentZoom);
        safeFlyTo(offsetCoords, currentZoom);
      }
      return;
    }

    // Direct stop click action
    if (clickedItem.type === 'stop') {
      const stopObj = clickedItem.item;
      setFollowing(false);
      userPannedAwayRef.current = true;
      if (stopObj && stopObj.id) {
        setScrolledStopId(stopObj.id);
      }
      if (mapRef.current && stopObj.lat && stopObj.lng) {
        const currentZoom = Math.max(mapRef.current.getZoom(), 15);
        const offsetCoords = getOffsetLatLng(stopObj.lat, stopObj.lng, panelHeight / 2, currentZoom);
        safeFlyTo(offsetCoords, currentZoom);
      }
      setSelectedVehicle(null);
      onSelectVehicleId?.(null);
      onSelectStop(stopObj);
      return;
    }
  };

  // Define tile layers based on style choice
  const tileURLs = {
    light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    osm: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    dark_osm: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
  };

  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const regionsLayerGroupRef = useRef<L.FeatureGroup | null>(null);
  const [zoom, setZoom] = useState(13);
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);

  // Background pre-fetching disabled to eliminate massive server thread blocking and API request storms.
  // Live departures are already fully hot-cached in memory on the server.

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if ((mapContainerRef.current as any)._leaflet_id) {
      try {
        if (mapRef.current) {
          mapRef.current.remove();
          mapRef.current = null;
        }
      } catch (e) {}
      (mapContainerRef.current as any)._leaflet_id = null;
    }

    // Create Leaflet Map centered on central Praha
    const map = L.map(mapContainerRef.current, {
      center: [50.0875, 14.4214],
      zoom: 13,
      zoomControl: false, // Custom zoom control is styled on the top-right
      attributionControl: false, // Disabled default attributions as requested
      minZoom: 3,
      maxZoom: 22
    });

    mapRef.current = map;
    setMapInstance(map);

    // Create custom vehicles pane to render vehicle markers above stop labels
    if (!map.getPane('vehiclesPane')) {
      const pane = map.createPane('vehiclesPane');
      pane.style.zIndex = '655'; // higher than default tooltips (650) but we boost tooltipPane and popupPane
    }
    const tooltipPane = map.getPane('tooltipPane');
    if (tooltipPane) {
      tooltipPane.style.zIndex = '1050'; // render tooltips above custom floating vehicle bubbles (z-index 1000)
    }
    const popupPane = map.getPane('popupPane');
    if (popupPane) {
      popupPane.style.zIndex = '1100'; // render popups above tooltips (1050)
    }

    // Track map zoom changes
    map.on('zoomend', () => {
      setZoom(map.getZoom());
    });

    // Track map zoom and move changes to update current bounds
    const updateBounds = () => {
      setCurrentBounds(map.getBounds());
    };

    map.on('moveend zoomend load resize', updateBounds);
    
    // Initial bounds calculation and size invalidation
    setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ animate: false });
        updateBounds();
      }
    }, 100);
    setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ animate: false });
        updateBounds();
      }
    }, 400);

    const handleWindowResize = () => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ animate: false });
      }
    };
    window.addEventListener("resize", handleWindowResize);

    // Disable following when user manually drags or zooms the map
    const handleUserMapMovement = () => {
      if (!programmaticMoveRef.current) {
        userPannedAwayRef.current = true;
        setFollowing(false);
        setTrackingUser(false);
      }
    };

    const handleUserDrag = () => {
      programmaticMoveRef.current = false;
      userPannedAwayRef.current = true;
      setFollowing(false);
      setTrackingUser(false);
    };

    map.on('dragstart drag', handleUserDrag);
    map.on('zoomstart', handleUserMapMovement);
    map.on('moveend zoomend', () => {
      programmaticMoveRef.current = false;
    });

    // Deselect vehicle when clicking empty space on the map
    map.on('click', () => {
      setSelectedVehicle(null);
      onSelectVehicleId?.(null);
    });

    // Add Tile Layer without attribution to satisfy request
    const tileLayer = L.tileLayer(tileURLs[mapStyle], {
      maxZoom: 22,
      maxNativeZoom: 19
    }).addTo(map);
    tileLayerRef.current = tileLayer;
    return () => {
      map.off('moveend zoomend load resize', updateBounds);

      // Clean up markers and active layers while the map is still alive
      activeLineStopsMarkersRef.current.forEach(marker => {
        try {
          map.removeLayer(marker);
        } catch (e) {}
      });
      activeLineStopsMarkersRef.current = [];

      try {
        map.remove();
      } catch (e) {}

      mapRef.current = null;
      setMapInstance(null);
      regionsLayerGroupRef.current = null;
      Object.keys(cityPillMarkersRef.current).forEach(id => {
        try {
          if (mapRef.current) mapRef.current.removeLayer(cityPillMarkersRef.current[id]);
        } catch (e) {}
      });
      cityPillMarkersRef.current = {};
      markersRef.current = {};
      stopMarkersRef.current = {};
      routePolylineRef.current = null;
    };
  }, []);

  // Reactively pan/center map when selectedCity changes & close previous vehicle/stop panel
  useEffect(() => {
    // Reset any previously selected vehicle/course/stop from the previous city
    setSelectedVehicle(null);
    onSelectVehicleId?.(null);
    onSelectStop?.(null);
    setSelectedCourse(null);
    setIsManualCourseSelected(false);
    setScrolledStopId(null);
    setFollowing(false);

    if (mapRef.current) {
      let center: [number, number] = [50.0875, 14.4214];
      if (selectedCity === 'Praha') {
        center = [50.0875, 14.4214];
      } else if (selectedCity === 'Roma') {
        center = [41.9028, 12.4964];
      } else if (selectedCity === 'Milano') {
        center = [45.4642, 9.1900];
      } else if (selectedCity === 'Ostrawa') {
        center = [49.8209, 18.2625];
      } else if (selectedCity === 'Wiedeń') {
        center = [48.2082, 16.3738];
      } else if (selectedCity === 'Barcelona') {
        center = [41.3874, 2.1686];
      }
      safeSetView(center, 12);
    }
  }, [selectedCity]);

  // Effect to render city pills / badges ("fasolki z miastem") on the map when zoomed out far (zoom <= 9.6, so they don't cover GPS dots)
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    const CITY_PILLS: Array<{
      id: string;
      name: string;
      coords: [number, number];
      cityKey?: 'Praha' | 'Roma' | 'Milano' | 'Ostrawa' | 'Wiedeń' | 'Barcelona';
      minZoom?: number;
      maxZoom?: number;
      targetFlyZoom?: number;
    }> = [
      { id: 'praha', name: 'Praha (PID)', coords: [50.0875, 14.4214], cityKey: 'Praha', minZoom: 3, maxZoom: 9.6, targetFlyZoom: 13 },
      { id: 'roma', name: 'Roma (ATAC)', coords: [41.9028, 12.4964], cityKey: 'Roma', minZoom: 3, maxZoom: 9.6, targetFlyZoom: 13 },
      { id: 'milano', name: 'Milano (ATM)', coords: [45.4642, 9.1900], cityKey: 'Milano', minZoom: 3, maxZoom: 9.6, targetFlyZoom: 13 },
      { id: 'ostrawa', name: 'Ostrava (DPO)', coords: [49.8209, 18.2625], cityKey: 'Ostrawa', minZoom: 3, maxZoom: 9.6, targetFlyZoom: 13 },
      { id: 'wieden', name: 'Wien (Wiener Linien)', coords: [48.2082, 16.3738], cityKey: 'Wiedeń', minZoom: 3, maxZoom: 9.6, targetFlyZoom: 13 },
      { id: 'barcelona', name: 'Barcelona (Renfe/FGC/AMB)', coords: [41.3874, 2.1686], cityKey: 'Barcelona', minZoom: 3, maxZoom: 9.6, targetFlyZoom: 13 }
    ];

    CITY_PILLS.forEach(city => {
      const isVisible = zoom <= 9.6 &&
        (!city.minZoom || zoom >= city.minZoom) &&
        (!city.maxZoom || zoom <= city.maxZoom);

      const existingMarker = cityPillMarkersRef.current[city.id];

      if (isVisible) {
        if (!existingMarker) {
          const pillHtml = `
            <div class="relative group cursor-pointer flex items-center justify-center transition-transform duration-200 hover:scale-110 active:scale-95" style="transform-origin: center center;">
              <!-- Marine/Sea Glow Halo Background (Poświata morska w tle) -->
              <div class="absolute -inset-2.5 rounded-[14px] bg-cyan-400/45 blur-md animate-pulse pointer-events-none" style="background-color: rgba(34, 211, 238, 0.45); filter: blur(8px);"></div>
              
              <!-- Dymek z miastem (Kształt dopasowany do dymków z morską poświatą) -->
              <div class="relative flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-gradient-to-r from-sky-600 via-sky-500 to-sky-700 text-white border-2 border-cyan-300 shadow-2xl font-sans transition-all duration-200" style="background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border: 2px solid #67e8f9; border-radius: 10px; box-shadow: 0 0 20px rgba(6, 182, 212, 0.85), 0 4px 14px rgba(0, 0, 0, 0.6);">
                <span class="text-xs font-black tracking-wide text-white drop-shadow-md whitespace-nowrap font-sans" style="font-family: var(--custom-app-font, sans-serif) !important; color: #ffffff; text-shadow: 0 1px 3px rgba(0,0,0,0.5);">${city.name}</span>
              </div>
            </div>
          `;

          const pillIcon = L.divIcon({
            className: 'custom-city-pill-icon',
            html: pillHtml,
            iconSize: [160, 36],
            iconAnchor: [80, 18]
          });

          const marker = L.marker(city.coords, {
            icon: pillIcon,
            zIndexOffset: 3500
          }).addTo(map);

          marker.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            if (city.cityKey && onSelectCity) {
              onSelectCity(city.cityKey);
            }
            safeFlyTo(city.coords, city.targetFlyZoom || 13);
          });

          cityPillMarkersRef.current[city.id] = marker;
        }
      } else {
        if (existingMarker) {
          try {
            map.removeLayer(existingMarker);
          } catch (e) {}
          delete cityPillMarkersRef.current[city.id];
        }
      }
    });
  }, [zoom, mapInstance, onSelectCity]);

  // Synchronize local edit points with editing region
  useEffect(() => {
    if (editingRegion) {
      if (editingRegion.points && editingRegion.points.length >= 3) {
        setLocalRegionPoints(editingRegion.points);
      } else {
        // Leave empty so that the click listener can spawn the polygon exactly at clicked position
        setLocalRegionPoints([]);
      }
    } else {
      setLocalRegionPoints([]);
    }
  }, [editingRegion]);

  // Effect to capture first click on map to spawn default region square
  useEffect(() => {
    const map = mapInstance;
    if (!map || !editingRegion || localRegionPoints.length > 0) return;

    const handleMapClickToSpawn = (e: any) => {
      const lat = e.latlng.lat;
      const lng = e.latlng.lng;
      const sizeLat = 0.0012;
      const sizeLng = 0.0020;
      const defaultPoints = [
        { lat: lat - sizeLat, lng: lng - sizeLng },
        { lat: lat - sizeLat, lng: lng + sizeLng },
        { lat: lat + sizeLat, lng: lng + sizeLng },
        { lat: lat + sizeLat, lng: lng - sizeLng }
      ];
      setLocalRegionPoints(defaultPoints);
    };

    map.on('click', handleMapClickToSpawn);
    
    // Visually show a temporary hint or crosshair on cursor
    L.DomUtil.addClass(map.getContainer(), 'cursor-crosshair');

    return () => {
      map.off('click', handleMapClickToSpawn);
      if (mapInstance) {
        L.DomUtil.removeClass(mapInstance.getContainer(), 'cursor-crosshair');
      }
    };
  }, [mapInstance, editingRegion, localRegionPoints]);

  // Handle drawing both static and interactive regions
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    // Create feature group if not exists
    if (!regionsLayerGroupRef.current) {
      regionsLayerGroupRef.current = L.featureGroup().addTo(map);
    }
    const group = regionsLayerGroupRef.current;
    group.clearLayers();

    // 1. Draw static (inactive or active but NOT being edited) regions
    const editingId = editingRegion ? editingRegion.id : null;
    regions.forEach((region) => {
      if (region.id === editingId) return; // Skip the one being edited, we draw it separately below
      
      // ONLY draw if the region is in the temporary visible list!
      const isTempVisible = tempVisibleRegionIds.includes(region.id);
      if (!isTempVisible) return;

      let points = region.points || [];
      if (typeof points === 'object' && !Array.isArray(points)) {
        points = Object.values(points);
      }
      if (points && points.length >= 3) {
        const isRegionEnabled = region.enabled !== false;
        const poly = L.polygon(points.map((p: any) => [p.lat, p.lng]), {
          color: isRegionEnabled ? '#10B981' : '#6B7280', // Emerald for active, Gray for inactive
          fillColor: isRegionEnabled ? '#10B981' : '#6B7280',
          fillOpacity: isRegionEnabled ? 0.08 : 0.03,
          weight: 1.5,
          dashArray: isRegionEnabled ? undefined : '3, 3'
        }).addTo(group);

        // Bind tooltip to show name on hover
        poly.bindTooltip(`
          <div class="text-[10px] font-bold uppercase tracking-wider text-white bg-slate-900 border border-slate-700/50 px-2 py-1 rounded shadow-md">
            ${region.name} ${isRegionEnabled ? '' : ' (Nieaktywna)'}
          </div>
        `, {
          direction: 'center',
          permanent: false,
          opacity: 0.95
        });
      }
    });

    // 2. Draw interactive editor region if we have one and it has points!
    if (editingRegion && localRegionPoints.length >= 3) {
      // Draw the editor polygon
      const editorPoly = L.polygon(localRegionPoints.map(p => [p.lat, p.lng]), {
        color: '#6366F1', // Indigo outline
        fillColor: '#6366F1',
        fillOpacity: 0.15,
        weight: 2.5,
        dashArray: '5, 5'
      }).addTo(group);

      // A. Corner Handles (draggable)
      localRegionPoints.forEach((p, idx) => {
        const marker = L.marker([p.lat, p.lng], {
          draggable: true,
          icon: L.divIcon({
            className: 'custom-vertex-icon',
            html: `
              <div class="w-4 h-4 bg-indigo-600 hover:bg-indigo-500 border-2 border-white rounded-full shadow-lg cursor-move flex items-center justify-center transition-all hover:scale-110 active:scale-95">
                <div class="w-1.5 h-1.5 bg-white rounded-full"></div>
              </div>
            `,
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          })
        }).addTo(group);

        // Bind tooltip with vertex info and delete instructions
        marker.bindTooltip(`
          <div class="text-[9px] font-bold text-slate-300 bg-slate-950/95 border border-slate-800 px-1.5 py-0.5 rounded shadow">
            Kliknij dwukrotnie by usunąć wierzchołek
          </div>
        `, { direction: 'top', offset: [0, -8] });

        // Update polygon visually on drag
        marker.on('drag', (e: any) => {
          const newLatLng = e.target.getLatLng();
          const currentPoints = [...localRegionPoints];
          currentPoints[idx] = { lat: newLatLng.lat, lng: newLatLng.lng };
          editorPoly.setLatLngs(currentPoints.map(pt => [pt.lat, pt.lng]));
        });

        // Save new position on dragend
        marker.on('dragend', (e: any) => {
          const newLatLng = e.target.getLatLng();
          setLocalRegionPoints(prev => {
            const updated = [...prev];
            updated[idx] = { lat: newLatLng.lat, lng: newLatLng.lng };
            return updated;
          });
        });

        // Double click to delete
        marker.on('dblclick', () => {
          if (localRegionPoints.length > 3) {
            setLocalRegionPoints(prev => prev.filter((_, i) => i !== idx));
          } else {
            alert(language === 'pl' ? 'Strefa musi mieć co najmniej 3 wierzchołki.' : 'A region must have at least 3 vertices.');
          }
        });
      });

      // B. Midpoint Handles ("łamanie ścian")
      const len = localRegionPoints.length;
      for (let i = 0; i < len; i++) {
        const p1 = localRegionPoints[i];
        const p2 = localRegionPoints[(i + 1) % len];
        const midLat = (p1.lat + p2.lat) / 2;
        const midLng = (p1.lng + p2.lng) / 2;

        const midMarker = L.marker([midLat, midLng], {
          draggable: true,
          icon: L.divIcon({
            className: 'custom-midpoint-icon',
            html: `
              <div class="w-3 h-3 bg-slate-400 hover:bg-indigo-500 border-2 border-white rounded-full shadow-md cursor-move opacity-75 hover:opacity-100 transition-all hover:scale-110"></div>
            `,
            iconSize: [12, 12],
            iconAnchor: [6, 6]
          })
        }).addTo(group);

        midMarker.bindTooltip(`
          <div class="text-[9px] font-bold text-slate-300 bg-slate-950/95 border border-slate-800 px-1.5 py-0.5 rounded shadow">
            Przeciągnij, aby złamać ścianę (dodać punkt)
          </div>
        `, { direction: 'top', offset: [0, -6] });

        // On drag, show bending lines
        midMarker.on('drag', (e: any) => {
          const dragLatLng = e.target.getLatLng();
          const tempPoints = [...localRegionPoints];
          tempPoints.splice(i + 1, 0, { lat: dragLatLng.lat, lng: dragLatLng.lng });
          editorPoly.setLatLngs(tempPoints.map(pt => [pt.lat, pt.lng]));
        });

        // On dragend, insert new vertex point permanently
        midMarker.on('dragend', (e: any) => {
          const dragLatLng = e.target.getLatLng();
          setLocalRegionPoints(prev => {
            const updated = [...prev];
            updated.splice(i + 1, 0, { lat: dragLatLng.lat, lng: dragLatLng.lng });
            return updated;
          });
        });
      }
    }

    return () => {
      // Clean up layer group on unmount
      if (regionsLayerGroupRef.current) {
        regionsLayerGroupRef.current.clearLayers();
      }
    };
  }, [mapInstance, regions, editingRegion, localRegionPoints, language, tempVisibleRegionIds]);

  // Custom routes polylines are rendered on-demand when clicking a vehicle/route


  const vehiclesRef = useRef<Vehicle[]>(vehicles);
  useEffect(() => {
    vehiclesRef.current = vehicles;
  }, [vehicles]);

  // Invalidate Map size when panelHeight changes to prevent covering up the vehicle on mobile
  useEffect(() => {
    if (mapRef.current) {
      const map = mapRef.current;
      const isDragging = isDraggingRef.current;

      const getTargetCoords = (): { lat: number; lng: number } | null => {
        if (!isFollowingRef.current || userPannedAwayRef.current) {
          return null;
        }
        if (scrolledStopId) {
          const scrolledStopObj = (
            (selectedCourse?.stops && selectedCourse.stops.find((s: any) => String(s.id) === String(scrolledStopId))) ||
            (customStops && customStops[scrolledStopId]) ||
            (stopsList && stopsList[scrolledStopId]) ||
            (stops && stops[scrolledStopId]) ||
            stopsList[scrolledStopId]
          );
          if (scrolledStopObj && scrolledStopObj.lat && scrolledStopObj.lng) {
            return { lat: scrolledStopObj.lat, lng: scrolledStopObj.lng };
          }
        }
        if (selectedVehicle) {
          const currentVehicleData = selectedVehicle.id === 'offline-course' 
            ? selectedVehicle 
            : vehiclesRef.current.find(v => v.id === selectedVehicle.id);
          if (currentVehicleData) {
            return { lat: currentVehicleData.lat, lng: currentVehicleData.lng };
          }
        }
        if (trackedVehicleFromStopPanel) {
          const currentVehicleData = vehiclesRef.current.find(v => v.id === trackedVehicleFromStopPanel.id);
          if (currentVehicleData) {
            return { lat: currentVehicleData.lat, lng: currentVehicleData.lng };
          }
        }
        if (selectedStop) {
          return { lat: selectedStop.lat, lng: selectedStop.lng };
        }
        return null;
      };

      const coords = getTargetCoords();
      
      if (isDragging) {
        map.invalidateSize({ animate: false });
        if (coords) {
          const offsetCoords = getOffsetLatLng(coords.lat, coords.lng, panelHeight / 2);
          safeSetView(offsetCoords, map.getZoom(), { animate: false });
        }
      } else {
        const timer = setTimeout(() => {
          if (mapRef.current) {
            const m = mapRef.current;
            m.invalidateSize({ animate: true });
            if (coords) {
              const offsetCoords = getOffsetLatLng(coords.lat, coords.lng, panelHeight / 2);
              safeSetView(offsetCoords, m.getZoom(), { animate: true });
            }
          }
        }, 150);
        return () => clearTimeout(timer);
      }
    }
  }, [panelHeight]);

  // Handle reactively loading stop markers when stops list changes or map initializes
  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    const isLightMap = mapStyle === 'light' || mapStyle === 'osm';

    // Clear existing stop markers
    Object.values(stopMarkersRef.current).forEach(marker => {
      if (map.hasLayer(marker)) {
        map.removeLayer(marker);
      }
    });
    stopMarkersListRef.current.forEach(marker => {
      if (map.hasLayer(marker)) {
        map.removeLayer(marker);
      }
    });
    stopMarkersRef.current = {};
    stopMarkersListRef.current = [];

    const showStops = zoom >= 15 || Boolean(selectedStop);

    // HUGE PERFORMANCE OPTIMIZATION: If we are zoomed out and no stop is selected,
    // we don't need to process or render any stop markers at all!
    if (!showStops && !selectedStop) {
      Object.values(stopMarkersRef.current).forEach(marker => {
        if (map.hasLayer(marker)) {
          map.removeLayer(marker);
        }
      });
      stopMarkersListRef.current.forEach(marker => {
        if (map.hasLayer(marker)) {
          map.removeLayer(marker);
        }
      });
      stopMarkersRef.current = {};
      stopMarkersListRef.current = [];
      return;
    }

    // Dynamic sizes for stops depending on zoom
    let stopDotClass = 'h-3 w-3';
    let stopIconSize: [number, number] = [40, 40];
    let stopIconAnchor: [number, number] = [20, 20];

    if (zoom <= 14) {
      stopDotClass = 'h-2 w-2';
      stopIconSize = [32, 32];
      stopIconAnchor = [16, 16];
    } else if (zoom === 15) {
      stopDotClass = 'h-2.5 w-2.5';
      stopIconSize = [40, 40];
      stopIconAnchor = [20, 20];
    } else if (zoom === 16) {
      stopDotClass = 'h-3.5 w-3.5';
      stopIconSize = [44, 44];
      stopIconAnchor = [22, 22];
    } else if (zoom === 17) {
      stopDotClass = 'h-4.5 w-4.5';
      stopIconSize = [48, 48];
      stopIconAnchor = [24, 24];
    } else if (zoom === 18) {
      stopDotClass = 'h-5.5 w-5.5';
      stopIconSize = [56, 56];
      stopIconAnchor = [28, 28];
    } else if (zoom === 19) {
      stopDotClass = 'h-6.5 w-6.5';
      stopIconSize = [64, 64];
      stopIconAnchor = [32, 32];
    } else if (zoom >= 20) {
      stopDotClass = 'h-8 w-8';
      stopIconSize = [72, 72];
      stopIconAnchor = [36, 36];
    }

    const favSet = new Set<string>();
    if (favorites && Array.isArray(favorites)) {
      favorites.forEach(f => favSet.add(String(f)));
    }
    try {
      const raw = localStorage.getItem('favorite_stops') || localStorage.getItem('ulubione_przystanki') || localStorage.getItem('favoriteStops') || localStorage.getItem('albatrosova_favorites');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((item: any) => {
            const idStr = typeof item === 'object' ? String(item.id || item.stopId) : String(item);
            if (idStr) favSet.add(idStr);
          });
        }
      }
    } catch (e) {}

    const PRAGUE_METRO_STATION_NAMES = new Set([
      'Nemocnice Motol', 'Petřiny', 'Nádraží Veleslavín', 'Bořislavka', 'Dejvická', 'Hradčanská', 'Malostranská', 'Staroměstská', 'Můstek', 'Muzeum', 'Náměstí Míru', 'Jiřího z Poděbrad', 'Flora', 'Želivského', 'Strašnická', 'Skalka', 'Depo Hostivař',
      'Zličín', 'Stodůlky', 'Luka', 'Lužiny', 'Hůrka', 'Nové Butovice', 'Jinonice', 'Radlická', 'Smíchovské nádraží', 'Anděl', 'Karlovo náměstí', 'Národní třída', 'Náměstí Republiky', 'Florenc', 'Křižíkova', 'Invalidovna', 'Palmovka', 'Českomoravská', 'Vysočanská', 'Kolbenova', 'Hloubětín', 'Rajská zahrada', 'Černý Most',
      'Letňany', 'Prosek', 'Střížkov', 'Ládví', 'Kobylisy', 'Nádraží Holešovice', 'Vltavská', 'Hlavní nádraží', 'I. P. Pavlova', 'Vyšehrad', 'Pražského povstání', 'Pankrác', 'Budějovická', 'Kačerov', 'Roztyly', 'Chodov', 'Opatov', 'Háje'
    ]);

    const seenMetroStations = new Set<string>();
    const normalizeStopId = (id: any) => String(id || '').trim();

    const visibleStops = Object.values(stopsList).filter(stop => {
      if (!stop) return false;
      if ((stop as any).isCustomDummy && (stop as any).showOnMap === false) return false;
      if ((stop as any).isMergedAlias && (!selectedStop || selectedStop.id !== stop.id)) return false;
      const sId = String(stop.id);
      const cleanSId = sId.includes('_') ? sId.split('_')[0] : sId;
      const isSelected = Boolean(
        selectedStop && (
          selectedStop.id === stop.id ||
          normalizeStopId(selectedStop.id) === normalizeStopId(stop.id) ||
          (Math.abs(selectedStop.lat - stop.lat) < 0.0001 && Math.abs(selectedStop.lng - stop.lng) < 0.0001)
        )
      );
      const isFav = favSet.has(sId) || favSet.has(cleanSId);

      // De-duplicate Prague Metro stops
      const isPragueStop = stop.cityName === 'Praha' || (stop as any).companyCode === 'PID' || sId.startsWith('u') || sId.startsWith('praha_') || sId.startsWith('pid_');
      const isMetroStop = isPragueStop && (sId.startsWith('PRG_METRO_') || PRAGUE_METRO_STATION_NAMES.has(stop.name));

      if (isMetroStop && !isSelected && !isFav) {
        if (seenMetroStations.has(stop.name)) {
          return false;
        }
        seenMetroStations.add(stop.name);
      }

      // Selected stop AND Favorites are ALWAYS loaded
      if (isSelected || isFav) return true;

      // Prague stops exception: only show Prague stops when zoomed in to zoom >= 15
      if (isPragueStop && zoom < 15) {
        return false;
      }

      const isViennaStop = stop.cityName === 'Wiedeń' || stop.cityName === 'Wien' || sId.startsWith('wien_') || sId.startsWith('vienna_');
      if (isViennaStop && zoom < 15) {
        return false;
      }

      const isRomeStop = stop.cityName === 'Roma' || sId.startsWith('rome_') || sId.startsWith('roma_');
      if (isRomeStop && zoom < 15) {
        return false;
      }

      const isMilanoStop = stop.cityName === 'Milano' || sId.startsWith('mil_') || sId.startsWith('milano_');
      if (isMilanoStop && zoom < 15) {
        return false;
      }

      const isOstravaStop = stop.cityName === 'Ostrawa' || stop.cityName === 'Ostrava' || sId.startsWith('ostrava_');
      if (isOstravaStop && zoom < 15) {
        return false;
      }

      // When zoomed out beyond required level, hide stop
      if (!showStops) return false;

      // Do NOT render non-favorite stops if map bounds are not yet available to avoid startup freezing
      if (!currentBounds) return false;

      // Only render stops strictly within current viewport bounds
      return currentBounds.contains([stop.lat, stop.lng]);
    });

    visibleStops.forEach(stop => {
      const isSelected = Boolean(
        selectedStop && (
          selectedStop.id === stop.id ||
          normalizeStopId(selectedStop.id) === normalizeStopId(stop.id)
        )
      );

      const sIdStr = String(stop.id);
      const isPragueStop = stop.cityName === 'Praha' || (stop as any).companyCode === 'PID' || sIdStr.startsWith('u') || sIdStr.startsWith('praha_') || sIdStr.startsWith('pid_');
      const isMetroStop = isPragueStop && (sIdStr.startsWith('PRG_METRO_') || PRAGUE_METRO_STATION_NAMES.has(stop.name));

      let shouldShowThisStop = false;
      if (selectedVehicle) {
        // Hide map stops in vehicle panel, unless explicitly selected
        shouldShowThisStop = isSelected;
      } else if (selectedStop && hideOtherStopsOnSelect) {
        // Only show the selected stop itself
        shouldShowThisStop = isSelected;
      } else {
        // Normal behavior: show if zoom is enough, OR if it's the selected stop
        shouldShowThisStop = showStops || isSelected;
      }

      if (!shouldShowThisStop) return;

      // Determine what types of vehicles stop here
      const { isTramType, isBusType, isTrainType } = getStopTransportTypes(stop, customStops);
      const isTrainStop = (isTrainType || stop.type === 'train') && !isTramType && !isBusType && stop.type !== 'tram' && stop.type !== 'bus';

      let borderClass = 'border-slate-500';
      if (isTrainType) {
        borderClass = 'border-emerald-500';
      } else if (isTramType && isBusType) {
        borderClass = 'border-t-amber-400 border-l-amber-400 border-b-rose-500 border-r-rose-500';
      } else if (isTramType) {
        borderClass = 'border-amber-400';
      } else if (isBusType) {
        borderClass = 'border-rose-500';
      }

      // Calculate average direction of travel for lines departing from this stop
      let sumDx = 0;
      let sumDy = 0;
      let count = 0;
      const stopLines = getLinesForStop(stop.id, stop.name);
      stopLines.forEach(lId => {
        const line = LINES[lId];
        if (line) {
          let lineSumDx = 0;
          let lineSumDy = 0;
          let lineTripCount = 0;

          if (line.tripStops) {
            Object.values(line.tripStops).forEach((tripStopIds: any) => {
              const idx = tripStopIds.indexOf(stop.id);
              if (idx !== -1) {
                let targetStop = null;
                let isForward = true;

                // 1. Try to find a target stop forward that is at least 15 meters away
                for (let f = idx + 1; f < tripStopIds.length; f++) {
                  const candidateId = tripStopIds[f];
                  const candidateStop = stopsList[candidateId] ;
                  if (candidateStop) {
                    const dLat = (candidateStop.lat - stop.lat) * 111000;
                    const dLng = (candidateStop.lng - stop.lng) * 65000;
                    const dist = Math.sqrt(dLat * dLat + dLng * dLng);
                    if (dist >= 15) {
                      targetStop = candidateStop;
                      isForward = true;
                      break;
                    }
                  }
                }

                // 2. If no forward stop is far enough, try backward
                if (!targetStop) {
                  for (let b = idx - 1; b >= 0; b--) {
                    const candidateId = tripStopIds[b];
                    const candidateStop = stopsList[candidateId] ;
                    if (candidateStop) {
                      const dLat = (candidateStop.lat - stop.lat) * 111000;
                      const dLng = (candidateStop.lng - stop.lng) * 65000;
                      const dist = Math.sqrt(dLat * dLat + dLng * dLng);
                      if (dist >= 15) {
                        targetStop = candidateStop;
                        isForward = false;
                        break;
                      }
                    }
                  }
                }

                // 3. Fallback: use immediate next or previous
                if (!targetStop) {
                  if (idx < tripStopIds.length - 1) {
                    const candidateId = tripStopIds[idx + 1];
                    targetStop = stopsList[candidateId] ;
                    isForward = true;
                  } else if (idx > 0) {
                    const candidateId = tripStopIds[idx - 1];
                    targetStop = stopsList[candidateId] ;
                    isForward = false;
                  }
                }

                if (targetStop) {
                  let dx = targetStop.lng - stop.lng;
                  let dy = targetStop.lat - stop.lat;
                  if (!isForward) {
                    dx = -dx;
                    dy = -dy;
                  }
                  const len = Math.sqrt(dx * dx + dy * dy);
                  if (len > 0) {
                    lineSumDx += dx / len;
                    lineSumDy += dy / len;
                    lineTripCount++;
                  }
                }
              }
            });
          }

          if (lineTripCount > 0) {
            sumDx += lineSumDx / lineTripCount;
            sumDy += lineSumDy / lineTripCount;
            count++;
          } else if (line.path) {
            const dir = getLineDirectionAtStop(stop.lat, stop.lng, line.path);
            if (dir) {
              sumDx += dir.dx;
              sumDy += dir.dy;
              count++;
            }
          }
        }
      });

      let angle = 0;
      let hasDirection = false;
      if (stop.stopDirection !== undefined && stop.stopDirection !== null && !isNaN(stop.stopDirection)) {
        angle = stop.stopDirection;
        hasDirection = true;
      } else if (count > 0) {
        const avgDx = sumDx / count;
        const avgDy = sumDy / count;
        if (Math.abs(avgDx) > 1e-5 || Math.abs(avgDy) > 1e-5) {
          angle = 90 - Math.atan2(avgDy, avgDx) * (180 / Math.PI);
          hasDirection = true;
        }
      }

      const linesForStop = getLinesForStop(stop.id, stop.name).map(lId => LINES[lId]).filter(Boolean);
      const allStopLineNames = new Set<string>();
      linesForStop.forEach((l: any) => { if (l && l.name) allStopLineNames.add(String(l.name)); });

      const currentStopDeps = getDeparturesForStopId(stop.id);
      currentStopDeps.forEach((dep: any) => {
        const lineName = dep.routeShortName || dep.routeId;
        if (lineName) allStopLineNames.add(String(lineName));
      });

      const lineNamesArr = Array.from(allStopLineNames);
      const hasNight = lineNamesArr.some(name => isNightLine(name));
      const hasRegular = lineNamesArr.some(name => !isNightLine(name));
      const isNightOnly = hasNight && !hasRegular;

      const tramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_tram_color=([^;]+)/) : null;
      const defaultTramColor = '#F7941F';
      const customTram = customTramColor || (tramMatch ? decodeURIComponent(tramMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_tram_color')) || defaultTramColor);
      const busMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_bus_color=([^;]+)/) : null;
      const defaultBusColor = '#bd202e';
      const customBus = customBusColor || (busMatch ? decodeURIComponent(busMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_bus_color')) || defaultBusColor);
      const nightMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_night_color=([^;]+)/) : null;
      const customNight = customNightColor || (nightMatch ? decodeURIComponent(nightMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_night_color')) || '#000000');

      const stopCustomColor = (stop as any).color || (customStops && customStops[stop.id]?.color);

      // Determine active transport types at this stop to style the arrow
      const activeColors: string[] = [];
      if (stopCustomColor) {
        activeColors.push(stopCustomColor);
      } else if (isNightOnly) {
        activeColors.push(customNight);
      } else {
        if (isTramType) activeColors.push(customTram);
        if (isBusType) activeColors.push(customBus);
        if (isTrainType) activeColors.push('#10b981');
      }
      if (activeColors.length === 0) activeColors.push('#64748b'); // slate-500

      let fillValue = activeColors[0];
      let arrowStroke = 'none';
      let arrowStrokeWidth = '0';

      if (stopCustomColor) {
        fillValue = stopCustomColor;
        arrowStroke = isLightMap ? '#ffffff' : '#000000';
        arrowStrokeWidth = '1';
      } else if (isNightOnly) {
        fillValue = customNight;
        arrowStroke = isLightMap ? '#ffffff' : '#000000';
        arrowStrokeWidth = '2';
      }

      let gradientDef = '';
      if (!stopCustomColor && activeColors.length > 1) {
        const gradientId = `arrow-grad-${stop.id}`;
        fillValue = `url(#${gradientId})`;
        
        let stopsHtml = '';
        if (activeColors.length === 2) {
          stopsHtml = `
            <stop offset="50%" stop-color="${activeColors[0]}" />
            <stop offset="50%" stop-color="${activeColors[1]}" />
          `;
        } else {
          stopsHtml = `
            <stop offset="33.3%" stop-color="${activeColors[0]}" />
            <stop offset="33.3%" stop-color="${activeColors[1]}" />
            <stop offset="66.6%" stop-color="${activeColors[1]}" />
            <stop offset="66.6%" stop-color="${activeColors[2]}" />
          `;
        }
        gradientDef = `
          <defs>
            <linearGradient id="${gradientId}" x1="0%" y1="0%" x2="100%" y2="0%">
              ${stopsHtml}
            </linearGradient>
          </defs>
        `;
      }

      let stopStyle = '';
      if (isMetroStop) {
        const stopLines = getLinesForStop(stop.id, stop.name);
        const hasA = stopLines.some(l => l.toUpperCase() === 'A') || stop.id.includes('_A_');
        const hasB = stopLines.some(l => l.toUpperCase() === 'B') || stop.id.includes('_B_');
        const hasC = stopLines.some(l => l.toUpperCase() === 'C') || stop.id.includes('_C_');
        
        let metroColor = '#005baf'; // standard PID metro blue
        if (hasA && !hasB && !hasC) metroColor = '#00A562';
        else if (hasB && !hasA && !hasC) metroColor = '#F8B322';
        else if (hasC && !hasA && !hasB) metroColor = '#CF003D';
        else if (hasA || hasB || hasC) metroColor = '#1e293b'; // transfer
        
        stopStyle = `background: ${metroColor}; border: 2.2px solid #ffffff; box-shadow: 0 0 10px ${metroColor};`;
      } else if (isSelected) {
        stopStyle = stopCustomColor 
          ? `background: ${stopCustomColor}; box-shadow: 0 0 15px ${stopCustomColor};` 
          : 'background: #6366f1;';
      } else if (stopCustomColor) {
        stopStyle = `background: ${stopCustomColor}; box-shadow: 0 2px 8px rgba(0,0,0,0.4);`;
      } else {
        if (isNightOnly) {
          stopStyle = `background: ${customNight}; border: 2.5px solid ${isLightMap ? '#ffffff' : '#000000'};`;
        } else if (isTramType && isBusType) {
          stopStyle = `background: linear-gradient(135deg, ${customTram} 50%, ${customBus} 50%);`;
        } else if (isTramType) {
          stopStyle = `background: ${customTram};`;
        } else if (isBusType) {
          stopStyle = `background: ${customBus};`;
        } else if (isTrainType) {
          stopStyle = 'background: #10b981;';
        } else {
          stopStyle = 'background: #64748b;';
        }
      }

      const arrowOffset = zoom === 15 ? -10 
        : (zoom === 16 ? -13 
        : (zoom === 17 ? -16 
        : (zoom === 18 ? -20 
        : (zoom === 19 ? -24 
        : -29))));
      const arrowSvgSize = zoom >= 20 ? 22 : (zoom === 19 ? 18 : (zoom === 18 ? 16 : (zoom === 17 ? 14 : (zoom === 16 ? 12 : 10))));

      // Get next 3 departures for this stop to show on hover / tooltip
      const stopDeps = currentStopDeps;
      const nextDepsHtml = stopDeps.length > 0 
        ? `<div class="mt-1 border-t border-slate-800/40 pt-1 text-[9px] text-slate-300 font-mono text-left max-h-[60px] overflow-hidden flex flex-col gap-0.5">
            ${stopDeps.slice(0, 3).map((d: any) => {
              const timeStr = d.estimatedTime || d.scheduledTime || '';
              return `<div class="flex items-center gap-1.5 min-w-[130px]">
                <span class="font-bold text-amber-400">${d.routeId}</span>
                <span class="text-slate-400 truncate max-w-[80px]">${d.headsign || ''}</span>
                <span class="ml-auto text-emerald-400 font-bold">${timeStr}</span>
              </div>`;
            }).join('')}
          </div>`
        : '';

      const isFinished = !!((firebaseStopArrows[stop.id] && firebaseStopArrows[stop.id].stopDirection !== undefined && firebaseStopArrows[stop.id].stopDirection !== null) || clientCheckedStops.includes(stop.id));

      const stopIcon = L.divIcon({
        className: 'custom-stop-icon',
        html: `
          <div class="group relative flex items-center justify-center w-full h-full">
            ${isSelected ? `
              <div class="absolute w-[200%] h-[200%] rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center animate-pulse z-[-1]"></div>
              <div class="absolute w-[150%] h-[150%] rounded-full bg-indigo-500/40 border border-indigo-500/50 flex items-center justify-center animate-ping z-[-1]"></div>
            ` : ''}
            
            ${isMetroStop ? `
              <div class="h-6 w-6 rounded-full flex items-center justify-center relative shadow-lg hover:scale-110 transition-all duration-200" style="${stopStyle}">
                <span class="text-white font-black text-[12px] font-sans leading-none select-none">M</span>
              </div>
            ` : `
              <div class="${stopDotClass} rounded-full flex items-center justify-center relative ${isSelected ? 'shadow-lg scale-125' : 'shadow-md'} group-hover:opacity-85 transition-all duration-200 animate-fade-in" style="${stopStyle}">
                ${isNightOnly ? (
                  isLightMap ? `
                    <div class="absolute inset-[2.5px] rounded-full bg-black"></div>
                  ` : `
                    <div class="absolute inset-[2px] rounded-full bg-white flex items-center justify-center">
                      <div class="w-[50%] h-[50%] rounded-full bg-black"></div>
                    </div>
                  `
                ) : `
                  <div class="absolute inset-[2px] rounded-full bg-black"></div>
                `}
              </div>
            `}

            ${showFinishedCheckmarks && isFinished ? `
              <div class="absolute inset-0 flex items-center justify-center z-[100] animate-fade-in" style="pointer-events: none;">
                <div class="w-7 h-7 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-lg" style="background-color: #10b981; border-color: #ffffff;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
              </div>
            ` : ''}
            
            ${hasDirection && !disableStopArrows ? `
              <div class="absolute inset-0 flex items-center justify-center pointer-events-none" style="transform: rotate(${angle}deg); transform-origin: center;">
                ${true ? `
                  <div class="absolute" style="transform: translateY(${arrowOffset}px);">
                    <svg width="${arrowSvgSize}" height="${arrowSvgSize}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 2L20 22L12 17L4 22L12 2Z" fill="${fillValue}" ${arrowStroke !== 'none' ? `stroke="${arrowStroke}" stroke-width="${arrowStrokeWidth}" stroke-linejoin="round"` : ''} />
                    </svg>
                  </div>
                ` : ''}
                ${isTrainStop ? `
                  <div class="absolute" style="transform: translateY(${-arrowOffset}px) rotate(180deg);">
                    <svg width="${arrowSvgSize}" height="${arrowSvgSize}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 2L20 22L12 17L4 22L12 2Z" fill="${fillValue}" ${arrowStroke !== 'none' ? `stroke="${arrowStroke}" stroke-width="${arrowStrokeWidth}" stroke-linejoin="round"` : ''} />
                    </svg>
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <div class="absolute bottom-[48px] bg-slate-950/60 backdrop-blur-md text-[10px] text-white font-medium px-2 py-1.5 rounded-xl shadow-2xl border border-slate-800/50 pointer-events-none opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity duration-200 flex flex-col items-center justify-center z-[1100]">
              <div class="flex items-center gap-1.5 font-bold font-sans">
                ${stop.onDemand ? `
                  <svg viewBox="0 0 24 24" class="w-4 h-4 text-red-500 animate-pulse shrink-0" fill="currentColor" style="width: 16px; height: 16px; color: #ef4444; animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite; display: inline-block; vertical-align: middle;">
                    <path d="M23 17c0 3.31-2.69 6-6 6v-1.5c2.48 0 4.5-2.02 4.5-4.5zM1 7c0-3.31 2.69-6 6-6v1.5C4.52 2.5 2.5 4.52 2.5 7zm7.01-2.68-4.6 4.6c-3.22 3.22-3.22 8.45 0 11.67s8.45 3.22 11.67 0l7.07-7.07c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-4.42 4.42-.71-.71 6.54-6.54c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-5.83 5.83-.71-.71 6.89-6.89c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-6.89 6.89-.69-.7 5.48-5.48c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-7.62 7.62c1.22 1.57 1.11 3.84-.33 5.28l-.71-.71c1.17-1.17 1.17-3.07 0-4.24l-.35-.35 4.07-4.07c.49-.49.49-1.28 0-1.77-.5-.48-1.29-.48-1.78.01" />
                  </svg>
                ` : ''}
                ${isTrainType ? '<svg class="inline-block mr-0.5 align-middle text-white shrink-0" viewBox="0 0 24 24" fill="currentColor" style="width: 14px; height: 14px;"><path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" /></svg>' : ''}
                <span>${stop.name}</span>
                ${(stop.stopCode || (stop as any).isCustom || (customStops && customStops[stop.id])) ? `<span class="bg-amber-500 text-slate-950 font-mono text-[9px] font-black px-1.5 py-0.5 rounded shadow-sm border border-amber-300">Nº ${stop.stopCode || '01'}</span>` : ''}
              </div>
            </div>
          </div>
        `,
        iconSize: stopIconSize,
        iconAnchor: stopIconAnchor
      });

      const marker = L.marker([stop.lat, stop.lng], { icon: stopIcon, zIndexOffset: 250 });
      
      if (shouldShowThisStop) {
        marker.addTo(map);
      }

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        handleMarkerProximityClick(stop.lat, stop.lng, { type: 'stop', item: stop });
      });

      marker.on('mouseover', () => {
        preloadStopData(stop);
      });

      stopMarkersRef.current[stop.id] = marker;
      stopMarkersListRef.current.push(marker);
    });

    return () => {
      Object.values(stopMarkersRef.current).forEach(marker => {
        if (map.hasLayer(marker)) {
          map.removeLayer(marker);
        }
      });
      stopMarkersListRef.current.forEach(marker => {
        if (map.hasLayer(marker)) {
          map.removeLayer(marker);
        }
      });
      stopMarkersRef.current = {};
      stopMarkersListRef.current = [];
    };
  }, [stops, mapRef.current, zoom, selectedStop, selectedStop?.id, hideOtherStopsOnSelect, currentBounds, selectedVehicle, disableStopArrows, disableStopEmojis, allDeparturesMap, firebaseStopArrows, showFinishedCheckmarks, clientCheckedStops, mapStyle, customTramColor, customBusColor, customNightColor, customSeasonalColor]);

  // Update map layer style when choice changes
  useEffect(() => {
    if (mapRef.current && tileLayerRef.current) {
      tileLayerRef.current.setUrl(tileURLs[mapStyle]);
    }
  }, [mapStyle]);

  // GPS update ticker and speed/angle calculation from coordinate changes for all cities
  useEffect(() => {
    const now = Date.now();
    effectiveVehicles.forEach(v => {
      if (!v || !v.id) return;
      const vLat = Number(v.lat);
      const vLng = Number(v.lng ?? (v as any).lon ?? (v as any).longitude);
      if (isNaN(vLat) || isNaN(vLng) || (vLat === 0 && vLng === 0)) return;

      // 1. Direct API Bearing / Heading check
      if (typeof v.bearing === 'number' && !isNaN(v.bearing) && v.bearing !== 0) {
        vehicleAnglesRef.current[v.id] = (v.bearing % 360 + 360) % 360;
      } else if (typeof (v as any).heading === 'number' && !isNaN((v as any).heading) && (v as any).heading !== 0) {
        vehicleAnglesRef.current[v.id] = ((v as any).heading % 360 + 360) % 360;
      } else if (typeof (v as any).angle === 'number' && !isNaN((v as any).angle) && (v as any).angle !== 0) {
        vehicleAnglesRef.current[v.id] = ((v as any).angle % 360 + 360) % 360;
      }

      const prev = prevPositionsRef.current[v.id];
      if (prev) {
        const dist = calculateDistance(prev.lat, prev.lng, vLat, vLng);
        // Calculate speed over elapsed time
        const elapsed = Math.max(1, (now - prev.time) / 1000);
        const speedKmh = Math.round((dist / elapsed) * 3.6);
        
        if (v.speed === 0) {
          calculatedSpeedsRef.current[v.id] = 0;
        } else if (dist > 0.5) { // only update if actually moved
          // Smooth the speed
          calculatedSpeedsRef.current[v.id] = Math.min(65, Math.max(10, speedKmh));
        }

        // Track last change of coordinates and update angle/direction if not supplied by API
        if (prev.lat !== vLat || prev.lng !== vLng) {
          lastVehicleUpdateTimesRef.current[v.id] = now;
          
          const dy = vLat - prev.lat;
          const dx = (vLng - prev.lng) * Math.cos((vLat * Math.PI) / 180);
          // Only compute new heading if distance changed significantly and bearing wasn't explicitly provided
          if ((Math.abs(dy) > 0.00001 || Math.abs(dx) > 0.00001) && (!v.bearing && !(v as any).heading && !(v as any).angle)) {
            const angle = (Math.atan2(dx, dy) * (180 / Math.PI) + 360) % 360;
            vehicleAnglesRef.current[v.id] = Math.round(angle);
          }
        }
      } else {
        // Fallback to static simulated speed
        calculatedSpeedsRef.current[v.id] = v.speed;
        lastVehicleUpdateTimesRef.current[v.id] = now;
      }
      // Store current coordinate
      prevPositionsRef.current[v.id] = { lat: vLat, lng: vLng, time: now };
    });
  }, [effectiveVehicles]);

  // Sync selectedVehicle coordinates to map pixel coordinates
  useEffect(() => {
    if (!mapRef.current || !selectedVehicle) {
      setVehiclePixelPos(null);
      return;
    }

    const isOfflineNoGps = Boolean(
      selectedVehicle.isOffline ||
      (selectedVehicle as any).isNoGps ||
      (selectedVehicle as any).isGpsOffline ||
      selectedVehicle.id === 'offline-course' ||
      selectedVehicle.direction === 'Pojazd nie nadaje GPS w tym momencie'
    );
    const isDummy = Boolean(
      selectedVehicle.isDummy ||
      selectedVehicle.isSimulated ||
      String(selectedVehicle.id || '').startsWith('dummy') ||
      String(selectedVehicle.id || '').startsWith('sim_')
    );

    if (isOfflineNoGps && !isDummy) {
      setVehiclePixelPos(null);
      return;
    }

    // Find latest state in effectiveVehicles array
    const latest = effectiveVehicles.find(v => v.id === selectedVehicle.id) || selectedVehicle;

    const updatePixelPos = () => {
      if (!mapRef.current) return;
      try {
        const point = mapRef.current.latLngToContainerPoint([latest.lat, latest.lng]);
        setVehiclePixelPos({ x: point.x, y: point.y });
      } catch (e) {
        console.warn("Failed to calculate pixel coordinate:", e);
      }
    };

    updatePixelPos();

    mapRef.current.on('move', updatePixelPos);
    mapRef.current.on('zoom', updatePixelPos);
    mapRef.current.on('viewreset', updatePixelPos);

    return () => {
      if (mapRef.current) {
        mapRef.current.off('move', updatePixelPos);
        mapRef.current.off('zoom', updatePixelPos);
        mapRef.current.off('viewreset', updatePixelPos);
      }
    };
  }, [selectedVehicle, effectiveVehicles]);

  // Track manual changes to selectedLineId or selectedCourse to decide when fitBounds is allowed
  useEffect(() => {
    if (selectedLineId !== prevLineIdRef.current) {
      if (selectedLineId) {
        shouldFitBoundsRef.current = true;
      }
      prevLineIdRef.current = selectedLineId;
    }
    if (selectedCourse !== prevCourseRef.current) {
      if (selectedCourse && !selectedVehicle) {
        shouldFitBoundsRef.current = true;
      }
      prevCourseRef.current = selectedCourse;
    }
  }, [selectedLineId, selectedCourse, selectedVehicle]);

  // Update Route Polyline when a line, vehicle or course is selected with on-demand high-res shape fetching
  useEffect(() => {
    if (!mapRef.current) return;

    // Remove existing polyline
    if (routePolylineRef.current) {
      mapRef.current.removeLayer(routePolylineRef.current);
      routePolylineRef.current = null;
    }

    const rawActiveLineId = (isManualCourseSelected && selectedCourse)
      ? (selectedCourse.routeId || selectedCourse.lineId || selectedVehicle?.lineId || selectedLineId)
      : (selectedVehicle?.lineId || selectedCourse?.routeId || selectedLineId);
    const activeLineIdRaw = rawActiveLineId === 'T8' ? '808' : rawActiveLineId;
    const activeLineId = activeLineIdRaw ? String(activeLineIdRaw).trim().replace(/^0+/, '') : '';
    if (!activeLineId) {
      lastFittedLineIdRef.current = null;
      return;
    }

    // Check if there is a matching custom route (dummy route)
    const isExplicitCustomRoute = Boolean(selectedVehicle?.isDummy) || (!LINES[activeLineId] && !LINES[rawActiveLineId] && !LINES[activeLineId === '808' ? 'T8' : activeLineId]);
    const matchedCustomRoute = isExplicitCustomRoute
      ? Object.values(customRoutes || {}).find(r => 
          r && r.lineId && (
            r.lineId.toUpperCase() === activeLineId.toUpperCase() ||
            r.lineId.toUpperCase() === String(rawActiveLineId || '').toUpperCase() ||
            (selectedVehicle && selectedVehicle.isDummy && selectedVehicle.lineId.toUpperCase() === r.lineId.toUpperCase())
          )
        )
      : null;

    if (matchedCustomRoute && ((matchedCustomRoute.stopIds && matchedCustomRoute.stopIds.length >= 2) || (matchedCustomRoute.returnStopIds && matchedCustomRoute.returnStopIds.length >= 2))) {
      const customRouteCoords: [number, number][] = [];
      const returnRouteCoords: [number, number][] = [];

      // Direction A coords
      if (matchedCustomRoute.stopIds && matchedCustomRoute.stopIds.length >= 2) {
        const cStops = matchedCustomRoute.stopIds
          .map((id: string) => getStopObject(id, stops, customStops))
          .filter((s: any): s is TransitStop => !!s && typeof s.lat === 'number' && typeof s.lng === 'number');

        for (let i = 0; i < cStops.length - 1; i++) {
          const sA = cStops[i];
          const sB = cStops[i + 1];
          const wpsKey = `${sA.id}_${sB.id}`;
          const revKey = `${sB.id}_${sA.id}`;
          let wps: any[] = [];
          if (matchedCustomRoute.waypoints) {
            if (matchedCustomRoute.waypoints[wpsKey]) wps = matchedCustomRoute.waypoints[wpsKey];
            else if (matchedCustomRoute.waypoints[revKey]) wps = [...matchedCustomRoute.waypoints[revKey]].reverse();
          }
          if (i === 0) customRouteCoords.push([sA.lat, sA.lng]);
          wps.forEach((w: any) => customRouteCoords.push([w.lat, w.lng]));
          customRouteCoords.push([sB.lat, sB.lng]);
        }
      }

      // Direction B (Return / Variant) coords
      if (matchedCustomRoute.returnStopIds && matchedCustomRoute.returnStopIds.length >= 2) {
        const rStops = matchedCustomRoute.returnStopIds
          .map((id: string) => getStopObject(id, stops, customStops))
          .filter((s: any): s is TransitStop => !!s && typeof s.lat === 'number' && typeof s.lng === 'number');

        for (let i = 0; i < rStops.length - 1; i++) {
          const sA = rStops[i];
          const sB = rStops[i + 1];
          const wpsKey = `${sA.id}_${sB.id}`;
          const revKey = `${sB.id}_${sA.id}`;
          let wps: any[] = [];
          if (matchedCustomRoute.returnWaypoints) {
            if (matchedCustomRoute.returnWaypoints[wpsKey]) wps = matchedCustomRoute.returnWaypoints[wpsKey];
            else if (matchedCustomRoute.returnWaypoints[revKey]) wps = [...matchedCustomRoute.returnWaypoints[revKey]].reverse();
          }
          if (wps.length === 0 && matchedCustomRoute.waypoints) {
            if (matchedCustomRoute.waypoints[wpsKey]) wps = matchedCustomRoute.waypoints[wpsKey];
            else if (matchedCustomRoute.waypoints[revKey]) wps = [...matchedCustomRoute.waypoints[revKey]].reverse();
          }
          if (i === 0) returnRouteCoords.push([sA.lat, sA.lng]);
          wps.forEach((w: any) => returnRouteCoords.push([w.lat, w.lng]));
          returnRouteCoords.push([sB.lat, sB.lng]);
        }
      } else if (matchedCustomRoute.stopIds && matchedCustomRoute.stopIds.length >= 2) {
        // Fallback for Direction B: reversed Direction A stops
        const rStops = [...matchedCustomRoute.stopIds].reverse()
          .map((id: string) => getStopObject(id, stops, customStops))
          .filter((s: any): s is TransitStop => !!s && typeof s.lat === 'number' && typeof s.lng === 'number');

        for (let i = 0; i < rStops.length - 1; i++) {
          const sA = rStops[i];
          const sB = rStops[i + 1];
          const wpsKey = `${sA.id}_${sB.id}`;
          const revKey = `${sB.id}_${sA.id}`;
          let wps: any[] = [];
          if (matchedCustomRoute.returnWaypoints) {
            if (matchedCustomRoute.returnWaypoints[wpsKey]) wps = matchedCustomRoute.returnWaypoints[wpsKey];
            else if (matchedCustomRoute.returnWaypoints[revKey]) wps = [...matchedCustomRoute.returnWaypoints[revKey]].reverse();
          }
          if (wps.length === 0 && matchedCustomRoute.waypoints) {
            if (matchedCustomRoute.waypoints[wpsKey]) wps = matchedCustomRoute.waypoints[wpsKey];
            else if (matchedCustomRoute.waypoints[revKey]) wps = [...matchedCustomRoute.waypoints[revKey]].reverse();
          }
          if (i === 0) returnRouteCoords.push([sA.lat, sA.lng]);
          wps.forEach((w: any) => returnRouteCoords.push([w.lat, w.lng]));
          returnRouteCoords.push([sB.lat, sB.lng]);
        }
      }

      const layers: L.Layer[] = [];
      const routeColor = matchedCustomRoute.color || '#F59E0B';

      const checkIsReturnTrip = (): boolean => {
        if (selectedVehicle) {
          if (
            String(selectedVehicle.direction) === '1' ||
            (selectedVehicle as any).isReturnDir === true ||
            String((selectedVehicle as any).isReturnDir) === 'true' ||
            (selectedVehicle as any).directionB === true ||
            String((selectedVehicle as any).directionB) === '1' ||
            String((selectedVehicle as any).directionB) === 'true' ||
            String(selectedVehicle.tripId || '').toLowerCase().includes('return') ||
            String(selectedVehicle.tripId || '').toLowerCase().includes('_b')
          ) {
            return true;
          }
        }
        if (selectedCourse) {
          if (
            String(selectedCourse.direction) === '1' ||
            (selectedCourse as any).isReturnDir === true ||
            String((selectedCourse as any).isReturnDir) === 'true' ||
            (selectedCourse as any).directionB === true ||
            String((selectedCourse as any).directionB) === '1' ||
            String((selectedCourse as any).directionB) === 'true' ||
            String(selectedCourse.tripId || '').toLowerCase().includes('return') ||
            String(selectedCourse.tripId || '').toLowerCase().includes('_b')
          ) {
            return true;
          }
        }
        if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
          const returnIds = (matchedCustomRoute.returnStopIds && matchedCustomRoute.returnStopIds.length >= 2)
            ? matchedCustomRoute.returnStopIds
            : [...(matchedCustomRoute.stopIds || [])].reverse();

          if (returnIds.length > 0) {
            const courseFirstStopId = String(selectedCourse.stops[0]?.id || selectedCourse.stops[0] || '');
            const courseLastStopId = String(selectedCourse.stops[selectedCourse.stops.length - 1]?.id || selectedCourse.stops[selectedCourse.stops.length - 1] || '');
            const returnFirstId = String(returnIds[0]);
            const returnLastId = String(returnIds[returnIds.length - 1]);

            if ((courseFirstStopId && courseFirstStopId === returnFirstId) || (courseLastStopId && courseLastStopId === returnLastId)) {
              return true;
            }
          }
        }
        const dirText = String(
          selectedVehicle?.direction ||
          selectedCourse?.direction ||
          selectedCourse?.headsign ||
          selectedCourse?.endStop ||
          ''
        ).trim().toLowerCase();

        if (dirText) {
          const returnIds = (matchedCustomRoute.returnStopIds && matchedCustomRoute.returnStopIds.length >= 2)
            ? matchedCustomRoute.returnStopIds
            : [...(matchedCustomRoute.stopIds || [])].reverse();

          if (returnIds.length > 0) {
            const returnLastId = returnIds[returnIds.length - 1];
            const returnLastStopObj = getStopObject(returnLastId, stops, customStops);
            const returnLastStopName = (returnLastStopObj?.name || '').trim().toLowerCase();

            if (returnLastStopName && (dirText.includes(returnLastStopName) || returnLastStopName.includes(dirText))) {
              return true;
            }
          }
        }
        return false;
      };

      const isReturnTrip = checkIsReturnTrip();

      const activeCoords = isReturnTrip
        ? (returnRouteCoords.length >= 2 ? returnRouteCoords : customRouteCoords)
        : (customRouteCoords.length >= 2 ? customRouteCoords : returnRouteCoords);

      if (activeCoords.length >= 2) {
        const glowPolyline = L.polyline(activeCoords, {
          color: routeColor,
          weight: 10,
          opacity: 0.35,
          lineJoin: 'round'
        });
        const mainPolyline = L.polyline(activeCoords, {
          color: routeColor,
          weight: 4,
          opacity: 0.95,
          lineJoin: 'round'
        });
        layers.push(glowPolyline, mainPolyline);
      }

      if (layers.length > 0) {
        const group = L.featureGroup(layers).addTo(mapRef.current);
        routePolylineRef.current = group;

        if (shouldFitBoundsRef.current && String(activeLineId) !== lastFittedLineIdRef.current) {
          try {
            mapRef.current.fitBounds(group.getBounds(), {
              paddingTopLeft: [50, 50],
              paddingBottomRight: [50, panelHeight + 50],
              maxZoom: 15
            });
            lastFittedLineIdRef.current = String(activeLineId);
            shouldFitBoundsRef.current = false;
          } catch (e) {}
        }
        return () => {
          if (routePolylineRef.current) {
            mapRef.current?.removeLayer(routePolylineRef.current);
            routePolylineRef.current = null;
          }
        };
      }
    }

    let isSubscribed = true;
    const isOstravaContext = ((selectedCity as any) === 'Ostrawa' || (selectedCity as any) === 'Ostrava') || (selectedVehicle && (selectedVehicle.cityName === 'Ostrawa' || selectedVehicle.cityName === 'Ostrava' || selectedVehicle.regionId === 'ostrava' || String(selectedVehicle.id || '').startsWith('OST_') || String(selectedVehicle.id || '').startsWith('OSTRAVA_')));
    let line = LINES[formatLineName(activeLineId)] || LINES[activeLineId] || null;
    if (!line) {
      line = {
        id: activeLineId,
        name: formatLineName(activeLineId),
        type: parseInt(activeLineId) < 100 ? 'tram' : 'bus',
        color: getCustomLineColor(activeLineId),
        origin: selectedCourse?.startStop || '',
        destination: selectedCourse?.endStop || '',
        stops: [],
        path: []
      };
    }

    const drawPolyline = (coordinates: [number, number][]) => {
      if (!mapRef.current || !isSubscribed) return;

      const tramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_tram_color=([^;]+)/) : null;
      const defaultTramColor = '#F7941F';
      const customTram = customTramColor || (tramMatch ? decodeURIComponent(tramMatch[1]) : defaultTramColor);
      const busMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_bus_color=([^;]+)/) : null;
      const defaultBusColor = '#bd202e';
      const customBus = customBusColor || (busMatch ? decodeURIComponent(busMatch[1]) : defaultBusColor);
      const nightMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_night_color=([^;]+)/) : null;
      const customNight = customNightColor || (nightMatch ? decodeURIComponent(nightMatch[1]) : '#000000');
      
      // Remove previous if any
      if (routePolylineRef.current) {
        mapRef.current.removeLayer(routePolylineRef.current);
      }

      const selectedVehicleCustomColor = selectedVehicle 
        ? ((selectedVehicle as any).customColor || getCustomLineColor(selectedVehicle.lineId) || getVehicleConfig(selectedVehicle.sideNumber, vehicleConfigs)?.color)
        : null;

      let routeColor = selectedVehicleCustomColor || line?.color || getCustomLineColor(activeLineId);
      if ((useDelayColorForEverything || useDelayColorForRoute || colorMarkersByDelay) && selectedVehicle) {
        routeColor = getDelayColorHex(selectedVehicle.delayMinutes, true, invertedPunctuality);
      } else if (selectedVehicleCustomColor) {
        routeColor = selectedVehicleCustomColor;
      }

      const glowPolyline = L.polyline(coordinates, {
        color: routeColor,
        weight: 10,
        opacity: 0.35,
        lineJoin: 'round'
      });

      const mainPolyline = L.polyline(coordinates, {
        color: routeColor,
        weight: 4,
        opacity: 0.95,
        lineJoin: 'round'
      });

      const group = L.featureGroup([glowPolyline, mainPolyline]).addTo(mapRef.current);
      routePolylineRef.current = group;

      // Only fit bounds if we have shouldFitBoundsRef.current flag active
      if (shouldFitBoundsRef.current && (selectedLineId || selectedCourse) && String(activeLineId) !== lastFittedLineIdRef.current) {
        try {
          mapRef.current.fitBounds(mainPolyline.getBounds(), {
            paddingTopLeft: [50, 50],
            paddingBottomRight: [50, panelHeight + 50],
            maxZoom: 15
          });
          lastFittedLineIdRef.current = String(activeLineId);
          shouldFitBoundsRef.current = false;
        } catch (e) {
          console.warn("Could not fit bounds:", e);
        }
      }
    };

    const targetRouteId = String(activeLineId);

    // Helper to safely compare line IDs including T8 / 808
    const compareLineId = (id1: any, id2: any) => {
      const c1 = String(id1 || '').trim().toUpperCase() === 'T8' ? '808' : String(id1 || '').trim();
      const c2 = String(id2 || '').trim().toUpperCase() === 'T8' ? '808' : String(id2 || '').trim();
      return c1 === c2;
    };

    let targetTripId = '';
    if (selectedCourse && compareLineId(selectedCourse.routeId || selectedCourse.lineId, targetRouteId) && selectedCourse.tripId) {
      targetTripId = String(selectedCourse.tripId);
    } else if (selectedVehicle && compareLineId(selectedVehicle.lineId, targetRouteId) && selectedVehicle.tripId) {
      targetTripId = String(selectedVehicle.tripId);
    }

    if (selectedVehicle && compareLineId(selectedVehicle.lineId, targetRouteId)) {
      const vehicleDirName = (selectedVehicle.direction || '').toLowerCase().trim();
      if ((!targetTripId || !line.tripStops?.[targetTripId]) && line.tripHeadsigns && vehicleDirName) {
        const foundId = Object.keys(line.tripHeadsigns).find(tId => {
          const h = line.tripHeadsigns![tId].toLowerCase().trim();
          return h.includes(vehicleDirName) || vehicleDirName.includes(h);
        });
        if (foundId) {
          targetTripId = foundId;
        }
      }
    }

    // Determine resolved direction name for smart direction keying and reversing
    const resolvedDir = String(
      selectedCourse?.direction ||
      selectedCourse?.headsign ||
      selectedCourse?.endStop ||
      selectedVehicle?.direction ||
      line?.destination ||
      ''
    ).trim().toLowerCase();

    const citySlug = (selectedCity || (selectedVehicle?.cityName) || 'city').toLowerCase().replace(/[^a-z0-9]/gi, '_');
    const dirSlug = resolvedDir ? resolvedDir.replace(/[^a-z0-9]/gi, '_') : 'dir0';
    const courseSlug = selectedCourse ? `${selectedCourse.startTime || ''}_${(selectedCourse.startStop || '').slice(0, 5)}_${(selectedCourse.endStop || '').slice(0, 5)}` : '';
    const cacheKey = `${citySlug}_${targetRouteId}_${targetTripId ? targetTripId : dirSlug}_${courseSlug}`;

    // Helper to get trip-specific or default line stops
    let lineStops = (targetTripId && line.tripStops && line.tripStops[targetTripId])
      ? line.tripStops[targetTripId]
      : (line.stops || []);

    if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
      lineStops = selectedCourse.stops.map((s: any) => s.id);
    }

    let smartLineStops = lineStops
      .map(id => getStopObject(id, stops, customStops))
      .filter((s): s is TransitStop => !!s && !hiddenStops.includes(String(s.id).trim()));

    const usedTripStops = Boolean(
      (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) ||
      (targetTripId && line.tripStops && line.tripStops[targetTripId])
    );

    if (!usedTripStops && smartLineStops.length > 0) {
      let shouldReverseStops = false;
      const cleanSemantic = (s: string) => (s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\b(dworzec|stacja|petla|przystanek|ostrava|opava|havirov|karvina|nadrazi|zastavka|namesti|tocna|terminal|sidliste|bahnhof|stazione|fermata)\b/gi, ' ')
        .replace(/[^a-z0-9]/g, '')
        .trim();

      const dirClean = cleanSemantic(resolvedDir);
      const originClean = cleanSemantic(line?.origin || '');
      const destClean = cleanSemantic(line?.destination || '');
      const firstStopClean = cleanSemantic(smartLineStops[0]?.name || '');
      const lastStopClean = cleanSemantic(smartLineStops[smartLineStops.length - 1]?.name || '');

      // 1. If destination/last stop already matches current vehicle direction -> keep current order (forward)
      if (dirClean && lastStopClean && (dirClean.includes(lastStopClean) || lastStopClean.includes(dirClean))) {
        shouldReverseStops = false;
      } else if (dirClean && destClean && (dirClean.includes(destClean) || destClean.includes(dirClean))) {
        shouldReverseStops = false;
      // 2. If origin/first stop matches current direction instead -> reverse to end at destination
      } else if (dirClean && firstStopClean && (dirClean.includes(firstStopClean) || firstStopClean.includes(dirClean))) {
        shouldReverseStops = true;
      } else if (dirClean && originClean && (dirClean.includes(originClean) || originClean.includes(dirClean))) {
        shouldReverseStops = true;
      // 3. Fallback to movingForward flag from telemetry
      } else if (selectedVehicle && selectedVehicle.movingForward === false) {
        shouldReverseStops = true;
      }

      if (shouldReverseStops) {
        smartLineStops = smartLineStops.slice().reverse();
      }
    }

    if (selectedCourse && selectedCourse.shapeCoords && selectedCourse.shapeCoords.length > 0) {
      drawPolyline(selectedCourse.shapeCoords);
      return;
    }

    // Build the stop-to-stop straight fallback path
    const fallbackPath: [number, number][] = (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0)
      ? selectedCourse.stops.map((s: any) => [s.lat, s.lng] as [number, number])
      : smartLineStops.map(s => [s.lat, s.lng] as [number, number]);

    // Helper to calculate distance in meters between two lat/lng points
    const calculatePointDist = (p1: [number, number], p2: [number, number]) => {
      const R = 6371e3;
      const φ1 = p1[0] * Math.PI / 180;
      const φ2 = p2[0] * Math.PI / 180;
      const Δφ = (p2[0] - p1[0]) * Math.PI / 180;
      const Δλ = (p2[1] - p1[1]) * Math.PI / 180;
      const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ/2) * Math.sin(Δλ/2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    // Score how well candidate shape coordinates match the course fallbackPath
    const evaluateShapeMatch = (candidateCoords: [number, number][], refPath: [number, number][]) => {
      if (!candidateCoords || candidateCoords.length < 2) {
        return { score: Infinity, alignedCoords: candidateCoords, isReversed: false };
      }
      if (!refPath || refPath.length < 2) {
        return { score: 0, alignedCoords: candidateCoords, isReversed: false };
      }
      const refStart = refPath[0];
      const refEnd = refPath[refPath.length - 1];
      const candStart = candidateCoords[0];
      const candEnd = candidateCoords[candidateCoords.length - 1];

      const normDist = calculatePointDist(candStart, refStart) + calculatePointDist(candEnd, refEnd);
      const revDist  = calculatePointDist(candEnd, refStart) + calculatePointDist(candStart, refEnd);

      const isReversed = revDist < 1000 && normDist > 2000;
      const effectiveCoords = isReversed ? candidateCoords.slice().reverse() : candidateCoords;
      const baseDist = isReversed ? revDist : normDist;

      // Sample up to 10 stops along refPath and calculate average distance to effectiveCoords
      let totalStopDist = 0;
      const sampleStep = Math.max(1, Math.floor(refPath.length / 8));
      let sampleCount = 0;
      for (let i = 0; i < refPath.length; i += sampleStep) {
        const rp = refPath[i];
        let minD = Infinity;
        const candStep = Math.max(1, Math.floor(effectiveCoords.length / 40));
        for (let j = 0; j < effectiveCoords.length; j += candStep) {
          const d = calculatePointDist(rp, effectiveCoords[j]);
          if (d < minD) minD = d;
        }
        totalStopDist += minD;
        sampleCount++;
      }
      const avgStopDist = sampleCount > 0 ? totalStopDist / sampleCount : 0;
      const score = baseDist + (avgStopDist > 250 ? (avgStopDist - 250) * 8 : 0);

      return {
        score,
        alignedCoords: effectiveCoords,
        isReversed
      };
    };

    // Align path direction with fallback stop sequence
    const alignPathDirection = (pathCoords: [number, number][], refStops: [number, number][]): [number, number][] => {
      return evaluateShapeMatch(pathCoords, refStops).alignedCoords;
    };

    // Check direction-specific shape cache for immediate full-route rendering
    let cachedCoords: [number, number][] | null = cachedRealShapesRef.current[cacheKey] || GLOBAL_REAL_SHAPES_CACHE[cacheKey] || null;

    if (cachedCoords && fallbackPath.length >= 2) {
      const match = evaluateShapeMatch(cachedCoords, fallbackPath);
      if (match.score >= 1200 || match.isReversed) {
        cachedCoords = null;
      }
    }

    if (!cachedCoords && fallbackPath.length >= 2) {
      const genericCacheKey = `${citySlug}_${targetRouteId}`;
      const genericCached = cachedRealShapesRef.current[genericCacheKey] || GLOBAL_REAL_SHAPES_CACHE[genericCacheKey];
      if (genericCached) {
        const match = evaluateShapeMatch(genericCached, fallbackPath);
        // Only reuse generic route shape if it matches without needing reversal (same direction)
        if (match.score < 800 && !match.isReversed) {
          cachedCoords = match.alignedCoords;
        }
      }
    }

    const initialPath = cachedCoords
      ? cachedCoords
      : fallbackPath;

    const alignedInitialPath = (fallbackPath.length >= 2)
      ? alignPathDirection(initialPath, fallbackPath)
      : initialPath;

    if (cachedCoords) {
      const alignedCachedCoords = (fallbackPath.length >= 2)
        ? alignPathDirection(cachedCoords, fallbackPath)
        : cachedCoords;
      cachedRealShapesRef.current[cacheKey] = alignedCachedCoords;
      GLOBAL_REAL_SHAPES_CACHE[cacheKey] = alignedCachedCoords;
      drawPolyline(alignedCachedCoords);
    } else {
      // Route line comes only from the GTFS shape fetched below — never
      // draw a generated straight stop-to-stop path while waiting for it.
      void alignedInitialPath;

      // Fetch the highly detailed real-world shape from the shapes API in the background using singleton index fetcher
      const fetchAndSetRealShape = async () => {
        shapeDebug.log('info', 'LiveMap', `Pobieranie kształtu trasy dla linii #${targetRouteId} (trip: ${targetTripId || 'brak'}, dir: ${resolvedDir})`, targetRouteId);
        try {
          // Helper to extract coordinates array from shape GeoJSON
          const extractCoords = (shapeGeoJson: any): [number, number][] | null => {
            if (!shapeGeoJson) return null;
            let rawCoords: any = null;
            if (shapeGeoJson.coordinates && Array.isArray(shapeGeoJson.coordinates)) {
              rawCoords = shapeGeoJson.coordinates;
            } else if (shapeGeoJson.geometry?.coordinates && Array.isArray(shapeGeoJson.geometry.coordinates)) {
              rawCoords = shapeGeoJson.geometry.coordinates;
            } else if (shapeGeoJson.features && Array.isArray(shapeGeoJson.features)) {
              const lineFeature = shapeGeoJson.features.find((f: any) => 
                f?.geometry?.type === 'LineString' || 
                f?.geometry?.type === 'MultiLineString' ||
                Array.isArray(f?.geometry?.coordinates)
              ) || shapeGeoJson.features[0];
              rawCoords = lineFeature?.geometry?.coordinates;
            } else if (shapeGeoJson.type === 'FeatureCollection' && Array.isArray(shapeGeoJson.features)) {
              const lineFeature = shapeGeoJson.features.find((f: any) => 
                f?.geometry?.type === 'LineString' || 
                f?.geometry?.type === 'MultiLineString' ||
                Array.isArray(f?.geometry?.coordinates)
              ) || shapeGeoJson.features[0];
              rawCoords = lineFeature?.geometry?.coordinates;
            } else if (shapeGeoJson.type === 'Feature' && shapeGeoJson.geometry?.coordinates) {
              rawCoords = shapeGeoJson.geometry.coordinates;
            }

            if (rawCoords && Array.isArray(rawCoords)) {
              let parsed = rawCoords;
              if (Array.isArray(rawCoords[0]) && Array.isArray(rawCoords[0][0])) {
                parsed = rawCoords.flat(1);
              }
              const coords = parsed
                .filter((pt: any) => Array.isArray(pt) && pt.length >= 2)
                .map((pt: any) => {
                  const num1 = Number(pt[0]);
                  const num2 = Number(pt[1]);
                  // Ensure we always return [lat, lng] format for Leaflet
                  // Latitude is always the larger number!
                  if (Math.abs(num1) > Math.abs(num2)) {
                    return [num1, num2] as [number, number];
                  } else {
                    return [num2, num1] as [number, number];
                  }
                });
              if (coords.length > 0) return coords;
            }
            return null;
          };

          let finalCoords: [number, number][] | null = null;

          // 0. Rome Route Shape & Stop Model Lookup
          const isRomeLine = selectedCity === 'Roma' || (selectedVehicle && (selectedVehicle.cityName === 'Roma' || selectedVehicle.regionId === 'rome' || String(selectedVehicle.id || '').startsWith('RM_') || String(selectedVehicle.id || '').startsWith('ROM_') || String(selectedVehicle.id || '').startsWith('ROME_')));
          if (!finalCoords && isRomeLine) {
            try {
              const cleanRomeLine = targetRouteId.replace(/^ROME_/i, '').replace(/^RM_/i, '').replace(/^ROM_/i, '').split('/')[0].trim();
              const tripParam = targetTripId || (selectedVehicle && selectedVehicle.tripId) || '';
              const dirParam = resolvedDir || (selectedVehicle && selectedVehicle.direction) || '';
              const romeRes = await fetch(`/api/rome/route-shape?lineId=${encodeURIComponent(cleanRomeLine)}&tripId=${encodeURIComponent(tripParam)}&direction=${encodeURIComponent(dirParam)}`);
              if (romeRes.ok && isSubscribed) {
                const romeData = await romeRes.json().catch(() => null);
                if (romeData && Array.isArray(romeData.path) && romeData.path.length >= 2) {
                  finalCoords = romeData.path;
                  if (Array.isArray(romeData.stops) && romeData.stops.length > 0) {
                    setActivePragueRouteStops(romeData.stops);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(cacheKey, romeData);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(`Roma_${cleanRomeLine}`, romeData);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(cleanRomeLine, romeData);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(targetRouteId, romeData);
                  }
                  shapeDebug.log('success', 'LiveMap', `Rome GTFS route shape dla ${targetRouteId} (${romeData.path.length} pkt)`, targetRouteId);
                }
              }
            } catch (e) {}

            if (finalCoords) {
              cachedRealShapesRef.current[cacheKey] = finalCoords;
              GLOBAL_REAL_SHAPES_CACHE[cacheKey] = finalCoords;
              drawPolyline(finalCoords);
            }
            if (isSubscribed) {
              setIsRouteLoading(false);
            }
            return;
          }

          // 0. Ostrava Route Shape & Stop Model Lookup
          const isOstravaLine = selectedCity === 'Ostrawa' || (selectedVehicle && (selectedVehicle.cityName === 'Ostrawa' || selectedVehicle.regionId === 'ostrava' || String(selectedVehicle.id || '').startsWith('OST_') || String(selectedVehicle.id || '').startsWith('OSTRAVA_')));
          if (!finalCoords && isOstravaLine) {
            try {
              const cleanOstravaLine = targetRouteId.replace(/^OSTRAVA_/i, '').replace(/^OST_/i, '');
              const ostravaHeadsign = resolvedDir || (selectedVehicle && (selectedVehicle.direction || (selectedVehicle as any).destination || (selectedVehicle as any).headsign)) || '';
              const ostravaTrip = targetTripId || (selectedVehicle && selectedVehicle.tripId) || '';
              const ostravaDirId = (selectedVehicle && (selectedVehicle as any).directionId !== undefined) ? String((selectedVehicle as any).directionId) : '';
              const ostravaRes = await fetch(`/api/ostrava/route-shape?lineId=${encodeURIComponent(cleanOstravaLine)}&destination=${encodeURIComponent(ostravaHeadsign)}&direction=${encodeURIComponent(resolvedDir)}&directionId=${encodeURIComponent(ostravaDirId)}&tripId=${encodeURIComponent(ostravaTrip)}`);
              if (ostravaRes.ok && isSubscribed) {
                const ostravaData = await ostravaRes.json().catch(() => null);
                if (ostravaData && Array.isArray(ostravaData.path) && ostravaData.path.length >= 2) {
                  finalCoords = ostravaData.path;
                  if (Array.isArray(ostravaData.stops) && ostravaData.stops.length > 0) {
                    setActivePragueRouteStops(ostravaData.stops);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(cacheKey, ostravaData);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(`Ostrawa_${cleanOstravaLine}_${ostravaHeadsign || 'default'}`, ostravaData);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(cleanOstravaLine, ostravaData);
                    GLOBAL_PRAGUE_COURSE_CACHE.set(targetRouteId, ostravaData);
                  }
                  shapeDebug.log('success', 'LiveMap', `Ostrava route shape dla ${targetRouteId} (${ostravaData.path.length} pkt)`, targetRouteId);
                }
              }
            } catch (e) {}

            if (finalCoords) {
              cachedRealShapesRef.current[cacheKey] = finalCoords;
              GLOBAL_REAL_SHAPES_CACHE[cacheKey] = finalCoords;
              drawPolyline(finalCoords);
            }
            if (isSubscribed) {
              setIsRouteLoading(false);
            }
            return;
          }

          // 0. Vienna Route Shape & Stop Model Lookup
          const isViennaLine = selectedCity === 'Wiedeń' || (selectedVehicle && (selectedVehicle.cityName === 'Wiedeń' || selectedVehicle.cityName === 'Wien' || selectedVehicle.regionId === 'vienna' || String(selectedVehicle.id || '').startsWith('WIEN_') || String(selectedVehicle.id || '').startsWith('VIENNA_')));
          if (!finalCoords && isViennaLine) {
            try {
              const cleanViennaLine = targetRouteId.replace(/^VIENNA_/i, '').replace(/^WIEN_/i, '');
              const viennaRes = await fetch(`/api/vienna/route-shape?lineId=${encodeURIComponent(cleanViennaLine)}`);
              if (viennaRes.ok && isSubscribed) {
                const viennaData = await viennaRes.json().catch(() => null);
                if (viennaData && Array.isArray(viennaData.path) && viennaData.path.length >= 2) {
                  finalCoords = viennaData.path;
                  if (Array.isArray(viennaData.stops) && viennaData.stops.length > 0) {
                    setActivePragueRouteStops(viennaData.stops);
                  }
                  shapeDebug.log('success', 'LiveMap', `Vienna route shape dla ${targetRouteId} (${viennaData.path.length} pkt)`, targetRouteId);
                }
              }
            } catch (e) {}

            if (finalCoords) {
              cachedRealShapesRef.current[cacheKey] = finalCoords;
              GLOBAL_REAL_SHAPES_CACHE[cacheKey] = finalCoords;
              drawPolyline(finalCoords);
            }
            if (isSubscribed) {
              setIsRouteLoading(false);
            }
            return;
          }

          // 0. Milano Route Shape & Stop Model Lookup
          const isMilanoLine = selectedCity === 'Milano' || (selectedVehicle && (selectedVehicle.cityName === 'Milano' || selectedVehicle.regionId === 'milano' || String(selectedVehicle.id || '').startsWith('MIL_') || String(selectedVehicle.id || '').startsWith('MILANO_')));
          if (!finalCoords && isMilanoLine) {
            try {
              const cleanMilanoLine = targetRouteId.replace(/^MILANO_/i, '').replace(/^MI_/i, '');
              const milanoRes = await fetch(`/api/milano/route-shape?lineId=${encodeURIComponent(cleanMilanoLine)}`);
              if (milanoRes.ok && isSubscribed) {
                const milanoData = await milanoRes.json().catch(() => null);
                if (milanoData && Array.isArray(milanoData.path) && milanoData.path.length >= 2) {
                  finalCoords = milanoData.path;
                  if (Array.isArray(milanoData.stops) && milanoData.stops.length > 0) {
                    setActivePragueRouteStops(milanoData.stops);
                  }
                  shapeDebug.log('success', 'LiveMap', `Milano GTFS route shape dla ${targetRouteId} (${milanoData.path.length} pkt)`, targetRouteId);
                }
              }
            } catch (e) {}

            if (finalCoords) {
              cachedRealShapesRef.current[cacheKey] = finalCoords;
              GLOBAL_REAL_SHAPES_CACHE[cacheKey] = finalCoords;
              drawPolyline(finalCoords);
            }
            if (isSubscribed) {
              setIsRouteLoading(false);
            }
            return;
          }

          // 0. Barcelona Route Shape & Stop Model Lookup
          const isBarcelonaLine = selectedCity === 'Barcelona' || (selectedVehicle && (selectedVehicle.cityName === 'Barcelona' || selectedVehicle.regionId === 'barcelona' || String(selectedVehicle.id || '').startsWith('BCN_')));
          if (!finalCoords && isBarcelonaLine) {
            try {
              const barcelonaTrip = targetTripId || selectedVehicle?.tripId || '';
              const barcelonaDir = resolvedDir || (selectedVehicle && (selectedVehicle.direction || (selectedVehicle as any).destination || (selectedVehicle as any).headsign)) || '';
              const barcelonaRes = await fetch(`/api/barcelona/route-shape?lineId=${encodeURIComponent(targetRouteId)}&tripId=${encodeURIComponent(barcelonaTrip)}&direction=${encodeURIComponent(barcelonaDir)}`);
              if (barcelonaRes.ok && isSubscribed) {
                const barcelonaData = await barcelonaRes.json().catch(() => null);
                if (barcelonaData && Array.isArray(barcelonaData.path) && barcelonaData.path.length >= 2) {
                  finalCoords = barcelonaData.path;
                  if (Array.isArray(barcelonaData.stops) && barcelonaData.stops.length > 0) {
                    setActivePragueRouteStops(barcelonaData.stops);
                  }
                  shapeDebug.log('success', 'LiveMap', `Barcelona GTFS route shape dla ${targetRouteId} (${barcelonaData.path.length} pkt)`, targetRouteId);
                }
              }
            } catch (e) {}

            if (finalCoords) {
              cachedRealShapesRef.current[cacheKey] = finalCoords;
              GLOBAL_REAL_SHAPES_CACHE[cacheKey] = finalCoords;
              drawPolyline(finalCoords);
            }
            if (isSubscribed) {
              setIsRouteLoading(false);
            }
            return;
          }

          // 0. Prague (PID) Route Shape & Stop Model Lookup
          const isPragueLine = targetRouteId.toUpperCase().startsWith('PID_') ||
            selectedCity === 'Praha' ||
            (selectedVehicle && (selectedVehicle.companyCode === 'PID' || selectedVehicle.cityName === 'Praha' || selectedVehicle.regionId === 'prague' || String(selectedVehicle.id || '').startsWith('PRG_')));

          if (!finalCoords && isPragueLine) {
            try {
              const cleanPragueLine = targetRouteId.replace(/^PID_/i, '').replace(/^L/, '');
              const pragueTrip = targetTripId || selectedVehicle?.tripId || '';
              const pragueDir = resolvedDir || '';
              const pragueRes = await fetch(`/api/golemio/route-shape?lineId=${encodeURIComponent(cleanPragueLine)}&tripId=${encodeURIComponent(pragueTrip)}&direction=${encodeURIComponent(pragueDir)}`);
              if (pragueRes.ok && isSubscribed) {
                const pragueData = await pragueRes.json().catch(() => null);
                if (pragueData && Array.isArray(pragueData.path) && pragueData.path.length >= 2) {
                  finalCoords = pragueData.path;
                  if (Array.isArray(pragueData.stops) && pragueData.stops.length > 0) {
                    setActivePragueRouteStops(pragueData.stops);
                  }
                  shapeDebug.log('success', 'LiveMap', `PID Prague GTFS route shape dla ${targetRouteId} (${pragueData.path.length} pkt)`, targetRouteId);
                }
              }
            } catch (e) {}

            if (finalCoords) {
              cachedRealShapesRef.current[cacheKey] = finalCoords;
              GLOBAL_REAL_SHAPES_CACHE[cacheKey] = finalCoords;
              drawPolyline(finalCoords);
            }
            if (isSubscribed) {
              setIsRouteLoading(false);
            }
            return;
          }

          if (finalCoords && (finalCoords as any[]).length > 0 && isSubscribed) {
            const match = evaluateShapeMatch(finalCoords, fallbackPath);
            const alignedFinalCoords = match.alignedCoords;
            cachedRealShapesRef.current[cacheKey] = alignedFinalCoords;
            GLOBAL_REAL_SHAPES_CACHE[cacheKey] = alignedFinalCoords;
            drawPolyline(alignedFinalCoords);
            shapeDebug.log('success', 'LiveMap', `Narysowano kształt ${alignedFinalCoords.length} punktów GPS na mapie dla linii #${targetRouteId} (${resolvedDir})`, targetRouteId);
          } else {
            // No GTFS shape for this line: draw no route line at all
            // instead of inventing a straight stop-to-stop path.
            shapeDebug.log('warning', 'LiveMap', `Brak geometrii shapes GTFS dla linii #${targetRouteId} — nie rysuję wygenerowanej trasy.`, targetRouteId);
          }
        } catch (err) {
          console.warn('Error downloading high-res line shape:', err);
        } finally {
          if (isSubscribed) {
            setIsRouteLoading(false);
          }
        }
      };

      fetchAndSetRealShape();
    }

    return () => {
      isSubscribed = false;
    };
  }, [selectedLineId, selectedVehicle?.lineId, selectedVehicle?.tripId, selectedVehicle?.id, selectedVehicle?.sideNumber, selectedCourse, selectedCourse?.routeId, selectedCourse?.tripId, useDelayColorForEverything, useDelayColorForRoute, colorMarkersByDelay, vehicleConfigs, linesLoaded, stops, isManualCourseSelected, customRoutes, customStops]);

  // Update Route Stops Markers on the map when a line or vehicle is selected
  useEffect(() => {
    if (!mapRef.current) return;

    // Clear existing active line stop markers
    activeLineStopsMarkersRef.current.forEach(marker => {
      if (mapRef.current?.hasLayer(marker)) {
        mapRef.current.removeLayer(marker);
      }
    });
    activeLineStopsMarkersRef.current = [];

    const activeLineId = selectedVehicle?.lineId || selectedCourse?.routeId || selectedLineId;
    if (!activeLineId || (zoom < 10 && !selectedVehicle)) return;

    const isOstravaCity = ((selectedCity as any) === 'Ostrawa' || (selectedCity as any) === 'Ostrava') || (selectedVehicle && (selectedVehicle.cityName === 'Ostrawa' || selectedVehicle.cityName === 'Ostrava' || selectedVehicle.regionId === 'ostrava' || String(selectedVehicle.id || '').startsWith('OST_') || String(selectedVehicle.id || '').startsWith('OSTRAVA_')));
    let line = LINES[activeLineId] || null;
    if (!line) {
      line = {
        id: activeLineId,
        name: activeLineId,
        type: parseInt(activeLineId) < 100 ? 'tram' : 'bus',
        color: parseInt(activeLineId) < 100 ? '#F7941F' : '#bd202e',
        origin: selectedCourse?.startStop || '',
        destination: selectedCourse?.endStop || '',
        stops: [],
        path: []
      };
    }

    const targetRouteId = String(activeLineId);
    let targetTripId = selectedVehicle && String(selectedVehicle.lineId) === targetRouteId && selectedVehicle.tripId
      ? String(selectedVehicle.tripId)
      : selectedCourse && String(selectedCourse.routeId) === targetRouteId && selectedCourse.tripId
        ? String(selectedCourse.tripId)
        : null;

    if (selectedVehicle && String(selectedVehicle.lineId) === targetRouteId) {
      let resolvedVehicleDir = getVehicleDirectionName(selectedVehicle, language);
      if (resolvedVehicleDir === 'Nieznany' || resolvedVehicleDir === 'Neznámý' || resolvedVehicleDir === 'Unknown') {
        resolvedVehicleDir = selectedCourse?.headsign || selectedCourse?.endStop || 'Nieznany';
      }
      const vehicleDirName = resolvedVehicleDir.toLowerCase().trim();
      if ((!targetTripId || !line.tripStops?.[targetTripId]) && line.tripHeadsigns && vehicleDirName) {
        const foundId = Object.keys(line.tripHeadsigns).find(tId => {
          const h = line.tripHeadsigns![tId].toLowerCase().trim();
          return h.includes(vehicleDirName) || vehicleDirName.includes(h);
        });
        if (foundId) {
          targetTripId = foundId;
        }
      }
    }

    let lineStops = (targetTripId && line.tripStops && line.tripStops[targetTripId])
      ? line.tripStops[targetTripId]
      : (line.stops || []);

    if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
      lineStops = selectedCourse.stops.map((s: any) => s.id);
    }

    // Check customRoutes first for custom/dummy vehicles or custom created lines
    let customRouteStops: any[] = [];
    const isExplicitCustomStop = Boolean(selectedVehicle?.isDummy) || !line || (line as any).isCustomRoute;
    if (customRoutes && isExplicitCustomStop) {
      const matchRoute = Object.values(customRoutes).find((r: any) =>
        r && (
          r.id === activeLineId ||
          (r.lineId && String(r.lineId).toUpperCase() === String(activeLineId).toUpperCase()) ||
          (selectedVehicle && selectedVehicle.lineId && String(r.lineId).toUpperCase() === String(selectedVehicle.lineId).toUpperCase()) ||
          (selectedVehicle && selectedVehicle.brigade && String(r.lineId).toUpperCase() === String(selectedVehicle.brigade).toUpperCase())
        )
      );

      if (matchRoute) {
        const isReturnTrip = Boolean(
          (selectedVehicle && (
            String(selectedVehicle.direction) === '1' ||
            (selectedVehicle as any).isReturnDir === true ||
            String((selectedVehicle as any).isReturnDir) === 'true' ||
            (selectedVehicle as any).directionB === true ||
            String((selectedVehicle as any).directionB) === '1' ||
            String((selectedVehicle as any).directionB) === 'true' ||
            (selectedVehicle.tripId && String(selectedVehicle.tripId).toLowerCase().includes('return')) ||
            (selectedVehicle.tripId && String(selectedVehicle.tripId).toLowerCase().includes('_b'))
          )) ||
          (selectedCourse && (
            String(selectedCourse.direction) === '1' ||
            (selectedCourse as any).isReturnDir === true ||
            String((selectedCourse as any).isReturnDir) === 'true' ||
            (selectedCourse as any).directionB === true ||
            String((selectedCourse as any).directionB) === '1' ||
            String((selectedCourse as any).directionB) === 'true' ||
            (selectedCourse.tripId && String(selectedCourse.tripId).toLowerCase().includes('return')) ||
            (selectedCourse.tripId && String(selectedCourse.tripId).toLowerCase().includes('_b'))
          ))
        );
        const targetStopIds = (isReturnTrip && matchRoute.returnStopIds && matchRoute.returnStopIds.length > 0)
          ? matchRoute.returnStopIds
          : ((matchRoute.stopIds && matchRoute.stopIds.length > 0) ? matchRoute.stopIds : matchRoute.returnStopIds || []);

        if (targetStopIds.length > 0) {
          customRouteStops = targetStopIds
            .map((id: string) => getStopObject(id, stops, customStops))
            .filter(Boolean);
        }
      }
    }

    let rawStopsList: any[] = [];
    if (customRouteStops.length > 0) {
      rawStopsList = customRouteStops.filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
    } else if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
      rawStopsList = selectedCourse.stops.map((s: any) => ({
        id: s.id,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        stopCode: s.stopCode || '',
        departureTime: s.departureTime || s.arrivalTime || ''
      })).filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
    } else if (activePragueRouteStops.length > 0) {
      rawStopsList = activePragueRouteStops.filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));

      // Direction verification for active route stops against vehicle destination
      if (selectedVehicle && rawStopsList.length > 1) {
        const normalizeCzechSimple = (s: string) => (s || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/\b(ostrava|opava|havirov|karvina|nadrazi|zastavka|namesti|tocna|terminal|sidliste)\b/gi, ' ')
          .replace(/[^a-z0-9]/g, '')
          .trim();
        const vDest = normalizeCzechSimple(selectedVehicle.direction || (selectedVehicle as any).destination || (selectedVehicle as any).headsign || '');
        const firstStop = normalizeCzechSimple(rawStopsList[0]?.name || '');
        const lastStop = normalizeCzechSimple(rawStopsList[rawStopsList.length - 1]?.name || '');
        if (vDest && firstStop && (vDest.includes(firstStop) || firstStop.includes(vDest)) && (!lastStop || (!vDest.includes(lastStop) && !lastStop.includes(vDest)))) {
          rawStopsList = rawStopsList.slice().reverse();
        }
      }
    } else {
      rawStopsList = lineStops
        .map(id => getStopObject(id, stops, customStops))
        .filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
    }

    // Fallback for dummy vehicles without assigned route structure
    if (rawStopsList.length === 0 && selectedVehicle && selectedVehicle.isDummy && customStops) {
      const allCStops = Object.values(customStops);
      const matching = allCStops.filter((st: any) => st && st.lines && st.lines.some((l: string) => l.toUpperCase() === String(selectedVehicle.lineId).toUpperCase()));
      if (matching.length > 0) {
        rawStopsList = matching;
      } else if (allCStops.length > 0) {
        rawStopsList = allCStops;
      }
    }

    const stopsList = rawStopsList.map((stop: any) => {
      const isTargetStop = stop.id === '14803' || 
                           stop.id === '14804' || 
                           stop.id === '292' || 
                           stop.id === '14460' || 
                           stop.id === '14983' || 
                           String(stop.name).toUpperCase().includes('ZAJEZDNIA');
      if (isTargetStop) {
        return { ...stop, name: 'Niedostępny dla podróżnych' };
      }
      return stop;
    });

    // Get color for line
    const lineColor = getCustomLineColor(selectedVehicle?.lineId || activeLineId) || line.color || (line.type === 'tram' ? '#F7941F' : '#bd202e');

    let closestIndex = -1;
    let minDistance = 0;
    if (selectedVehicle && stopsList.length > 0) {
      closestIndex = getApproachingStopIndex(selectedVehicle.lat, selectedVehicle.lng, stopsList, selectedVehicle.delayMinutes);
      minDistance = calculateDistance(selectedVehicle.lat, selectedVehicle.lng, stopsList[closestIndex].lat, stopsList[closestIndex].lng);
    }

    const { isUnavailable: isRouteUnavailable } = getLineUnavailableStatus(selectedVehicle, selectedCourse, selectedLineId, customRoutes);

    stopsList.forEach((stop: any, origIdx: number) => {
      const isScrolledStop = scrolledStopId === stop.id;

      // Determine active color for this stop marker and label (normal line color or delay color)
      let activeMarkerColor = lineColor;
      const selectedVehicleCustomColor = selectedVehicle 
        ? ((selectedVehicle as any).customColor || getCustomLineColor(selectedVehicle.lineId) || getVehicleConfig(selectedVehicle.sideNumber, vehicleConfigs)?.color)
        : null;

      if ((useDelayColorForEverything || useDelayColorForRoute || colorMarkersByDelay) && selectedVehicle) {
        activeMarkerColor = getVehicleStatusHex(selectedVehicle.delayMinutes);
      } else if (selectedVehicleCustomColor) {
        activeMarkerColor = selectedVehicleCustomColor;
      }

      // Create stop sign (white circle inside red circle) for unavailable routes or standard stop circle
      const borderCol = isLightUi ? '#ffffff' : '#000000';
      const stopHtml = isRouteUnavailable ? `
        <div class="relative flex items-center justify-center w-full h-full">
          <div class="w-5 h-5 rounded-full bg-red-600 border-2 border-white flex items-center justify-center shadow-lg transition-transform hover:scale-125" title="Znak STOP - Linia niedostępna dla podróżnych">
            <div class="w-2 h-2 rounded-full bg-white"></div>
          </div>
        </div>
      ` : `
        <div class="relative flex items-center justify-center w-full h-full">
          <div class="rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.35)] transition-all duration-300 w-3.5 h-3.5 flex items-center justify-center hover:scale-125" style="background-color: ${activeMarkerColor}; border: 1.5px solid ${borderCol}">
            <div class="w-1.5 h-1.5 rounded-full bg-black"></div>
          </div>
        </div>
      `;

      const customStopIcon = L.divIcon({
        className: 'active-line-stop-icon',
        html: stopHtml,
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });

      const marker = L.marker([stop.lat, stop.lng], { 
        icon: customStopIcon, 
        zIndexOffset: isScrolledStop ? 2500 : 1500 
      });
      marker.addTo(mapRef.current!);

      // Create a permanent transparent label below the marker with dynamic color and shadow tailored to theme
      const labelTextColor = isLightUi ? '#0f172a' : '#f8fafc';
      const labelShadow = isLightUi
        ? '0 1px 2px #ffffff, 0 0 3px #ffffff'
        : '0 1px 3px #000000, 0 0 3px #000000';

      const isOfflineCourse = selectedVehicle?.id === 'offline-course' || (selectedCourse && !selectedVehicle) || (selectedVehicle && (selectedVehicle as any).isOffline);

      const stopSignBadge = isRouteUnavailable ? `<span class="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-red-600 border border-white shrink-0 shadow-xs mr-1"><span class="w-1.5 h-1.5 rounded-full bg-white"></span></span>` : '';

      const labelContent = `
        <div class="font-sans font-extrabold tracking-wide whitespace-nowrap text-center text-[10.5px] flex items-center justify-center" style="color: ${labelTextColor}; text-shadow: ${labelShadow}">
          ${stopSignBadge}${stop.name}${shouldDisplayStopCode(stop.stopCode) ? ` ${stop.stopCode}` : ''}
          ${isOfflineCourse && stop.departureTime ? ` <span class="ml-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-black text-white shadow-sm" style="background-color: ${activeMarkerColor}">${stop.departureTime}</span>` : ''}
        </div>
      `;

      if (showRouteStopLabels) {
        marker.bindTooltip(labelContent, {
          permanent: true,
          direction: 'bottom',
          offset: [0, 6],
          className: 'custom-stop-tooltip select-none bg-transparent'
        });
      }

      if (isOfflineCourse && stop.departureTime) {
        const popupContent = `
          <div class="p-2 font-sans min-w-[125px] text-center select-none ${isLightUi ? 'text-slate-800' : 'text-slate-200'}">
            <div class="text-[9px] font-black text-slate-400 uppercase tracking-wider">${language === 'pl' ? 'PRZYSTANEK' : 'STOP'}</div>
            <div class="text-xs font-black mt-0.5 ${isLightUi ? 'text-slate-800' : 'text-white'}">${stop.name}</div>
            <div class="mt-2 py-1.5 px-2 rounded-lg flex flex-col items-center" style="background-color: ${activeMarkerColor}18; border: 1px solid ${activeMarkerColor}40">
              <div class="text-[8.5px] font-black uppercase tracking-wider" style="color: ${activeMarkerColor}">${language === 'pl' ? 'Planowy odjazd' : 'Scheduled departure'}</div>
              <div class="text-[17px] font-mono font-black mt-0.5" style="color: ${activeMarkerColor}">${stop.departureTime}</div>
            </div>
          </div>
        `;
        marker.bindPopup(popupContent, {
          className: 'custom-stop-popup'
        });
      }

      // Custom Leaflet Popup when selected/clicked!
      if (selectedVehicle && !isOfflineCourse && closestIndex !== -1) {
        const isDeparted = origIdx < closestIndex;
        const isCurrent = origIdx === closestIndex;
        
        let etaLabel = '';
        const now = getLocalTime();
        const diffIndex = origIdx - closestIndex;
        const baseOffsetMs = diffIndex * 90 * 1000;
        
        const delayMin = selectedVehicle.delayMinutes || 0;
        const schedTime = new Date(now.getTime() + baseOffsetMs - delayMin * 60 * 1000);
        const actualTime = new Date(now.getTime() + baseOffsetMs);
        const schedHH = String(schedTime.getHours()).padStart(2, '0');
        const schedMM = String(schedTime.getMinutes()).padStart(2, '0');
        const actualHH = String(actualTime.getHours()).padStart(2, '0');
        const actualMM = String(actualTime.getMinutes()).padStart(2, '0');
        
        if (isDeparted) {
          etaLabel = '';
        } else if (isCurrent) {
          const timePart = (stop as any).departureTime || (stop as any).arrivalTime;
          let showEtaFromTime = false;
          let diffMins = 0;
          if (timePart) {
            try {
              const [sh, sm] = timePart.split(':').map(Number);
              const delay = selectedVehicle.delayMinutes || 0;
              const stopSchedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0);
              const stopPredictedDate = new Date(stopSchedDate.getTime() + delay * 60 * 1000);
              let diffMs = stopPredictedDate.getTime() - now.getTime();
              if (diffMs < -12 * 60 * 60 * 1000) diffMs += 24 * 60 * 60 * 1000;
              diffMins = Math.round(diffMs / (60 * 1000));
              if (diffMins >= 2) {
                showEtaFromTime = true;
              }
            } catch (e) {}
          }

          if (showEtaFromTime) {
            etaLabel = `${diffMins} min`;
          } else {
            const mSpeed = Math.max(3, (calculatedSpeedsRef.current[selectedVehicle.id] || selectedVehicle.speed || 15) / 3.6);
            const seconds = Math.round(minDistance / mSpeed);
            if (seconds < 15) {
              etaLabel = '>>>';
            } else {
              etaLabel = `${Math.ceil(seconds / 60)} min`;
            }
          }
        } else {
          const extraSec = (origIdx - closestIndex) * 90;
          const mSpeed = Math.max(3, (calculatedSpeedsRef.current[selectedVehicle.id] || selectedVehicle.speed || 15) / 3.6);
          const totalSec = Math.round(minDistance / mSpeed) + extraSec;
          etaLabel = `${Math.max(1, Math.round(totalSec / 60))} min`;
        }

        const isEarly = delayMin < 0;
        const hasDelay = delayMin > 0;
        const delayPill = hasDelay ? `
          <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50">
            +${delayMin} min
          </span>
        ` : isEarly ? `
          <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/50">
            -${Math.abs(delayMin)} min
          </span>
        ` : '';

         const etaDisplay = etaLabel ? (
          etaLabel.toLowerCase().includes('min') 
            ? `za <span class="text-2xl font-extrabold mx-1 text-slate-850 dark:text-white font-display tracking-tight">${etaLabel.replace(/\s*[mM][iI][nN]/g, '')}</span> min` 
            : etaLabel === '>>>'
              ? `<span class="inline-flex items-center gap-0.5 text-indigo-500 dark:text-indigo-400 font-black text-lg tracking-widest font-mono">
                   <span class="inline-block chevron-animate-1">&gt;</span>
                   <span class="inline-block chevron-animate-2">&gt;</span>
                   <span class="inline-block chevron-animate-3">&gt;</span>
                 </span>`
              : `<span class="text-[15px] font-extrabold text-indigo-500 dark:text-indigo-400 font-display">${etaLabel}</span>`
        ) : (isDeparted ? (language === 'pl' ? 'Odjechał' : 'Departed') : '');

        const popupContent = `
          <div class="p-3 font-sans min-w-[160px] text-center select-none ${isLightUi ? 'text-slate-800' : 'text-slate-200'}">
            <div class="text-[9px] font-black text-slate-400 uppercase tracking-widest">${language === 'pl' ? 'KURSOWY PRZYSTANEK' : 'ROUTE STOP'}</div>
            <div class="text-xs font-black mt-1 ${isLightUi ? 'text-slate-900' : 'text-white'}">${stop.name}</div>
            <div class="mt-2.5 py-2 px-3 rounded-xl flex flex-col items-center" style="background-color: ${activeMarkerColor}15; border: 1px solid ${activeMarkerColor}30">
              <div class="text-[8.5px] font-bold uppercase tracking-wider" style="color: ${activeMarkerColor}">
                ${isDeparted ? (language === 'pl' ? 'Odjechał' : 'Departed') : (language === 'pl' ? 'Przyjedzie za' : 'Arriving in')}
              </div>
              <div class="text-lg font-black mt-0.5" style="color: ${activeMarkerColor}">
                ${isDeparted ? '—' : (etaLabel || '—')}
              </div>
            </div>
            ${(stop as any).departureTime ? `
              <div class="mt-2 text-[10px] text-slate-400 font-medium">
                ${language === 'pl' ? 'Planowy odjazd:' : 'Scheduled:'} <strong class="text-slate-300 font-mono">${(stop as any).departureTime}</strong>
              </div>
            ` : ''}
            ${delayPill ? `
              <div class="mt-1.5 flex justify-center">
                ${delayPill}
              </div>
            ` : ''}
          </div>
        `;
        marker.bindPopup(popupContent, {
          className: 'custom-stop-popup',
          maxWidth: 240
        });
      }

      // Clicking on this stop should FLY to the stop, and open the popup
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setFollowing(false); // Stop following vehicle!
        if (mapRef.current) {
          const currentZoom = mapRef.current.getZoom();
          const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, 80);
          safeSetView(offsetCoords, currentZoom);
        }
        setScrolledStopId(stop.id);
        marker.openPopup();
      });

      activeLineStopsMarkersRef.current.push(marker);
    });

    return () => {
      activeLineStopsMarkersRef.current.forEach(marker => {
        if (mapRef.current?.hasLayer(marker)) {
          mapRef.current.removeLayer(marker);
        }
      });
      activeLineStopsMarkersRef.current = [];
    };
  }, [selectedLineId, selectedVehicle?.lineId, selectedVehicle?.tripId, selectedVehicle?.id, selectedVehicle, selectedVehicle?.sideNumber, selectedVehicle?.delayMinutes, selectedCourse, selectedCourse?.routeId, selectedCourse?.tripId, useDelayColorForEverything, useDelayColorForRoute, colorMarkersByDelay, vehicleConfigs, stops, customRoutes, customStops, scrolledStopId, isLightUi, isMidnightUi, isGrayUi, language, zoom, showRouteStopLabels]);

  // Handle auto-focus of selected stops from sidebar/schedules
  const prevSelectedStopIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (selectedStop && mapRef.current) {
      if (prevSelectedStopIdRef.current !== selectedStop.id) {
        prevSelectedStopIdRef.current = selectedStop.id;
        setTrackedVehicleFromStopPanel(null);
        setFollowing(false);
        const currentZoom = mapRef.current.getZoom();
        const offsetCoords = getOffsetLatLng(selectedStop.lat, selectedStop.lng, panelHeight / 2);
        safeSetView(offsetCoords, currentZoom, {
          animate: true,
          duration: 0.8
        });
      }
    } else {
      prevSelectedStopIdRef.current = null;
    }
  }, [selectedStop?.id, panelHeight]);

  // Update Vehicles Live Positions smoothly
  useEffect(() => {
    if (!mapRef.current) return;

    // Filter vehicles by selected line id
    let activeVehicles = selectedLineId
      ? effectiveVehicles.filter(v => v.lineId === selectedLineId)
      : effectiveVehicles;

    // Filter by selected stop: ONLY show vehicles heading to this stop
    if (selectedStop) {
      const stopVehicleIds = new Set(
        departures
          .map(d => d.matchingVehicle?.id)
          .filter(Boolean)
      );
      activeVehicles = activeVehicles.filter(v => 
        stopVehicleIds.has(v.id) || (trackedVehicleFromStopPanel && v.id === trackedVehicleFromStopPanel.id)
      );
    }

    // Filter by general vehicle type (all, tram, bus)
    if (filterVehicleType === 'tram') {
      activeVehicles = activeVehicles.filter(v => v.type === 'tram' || v.type === 'metro');
    } else if (filterVehicleType === 'bus') {
      activeVehicles = activeVehicles.filter(v => v.type === 'bus');
    }

    // Filter by searched line, model, or side number
    if (filterSearchQuery.trim()) {
      const q = filterSearchQuery.toLowerCase().trim();
      activeVehicles = activeVehicles.filter(v => {
        const lineName = LINES[v.lineId]?.name || v.lineId;
        const matchesLine = lineName.toLowerCase().includes(q);
        const matchesModel = v.model.toLowerCase().includes(q);
        const matchesSide = v.sideNumber.toLowerCase().includes(q);
        return matchesLine || matchesModel || matchesSide;
      });
    }

    // Filter by added line chips (supporting multiple lines!)
    if (lineChips.length > 0) {
      activeVehicles = activeVehicles.filter(v => {
        const lineName = (LINES[v.lineId]?.name || v.lineId).toLowerCase();
        return lineChips.some(chip => {
          const c = chip.toLowerCase().trim();
          return v.lineId.toLowerCase() === c || lineName === c;
        });
      });
    }

    // Filter by specific model name from database
    if (filterVehicleModel !== 'all') {
      activeVehicles = activeVehicles.filter(v => v.model === filterVehicleModel);
    }

    // Filter by dynamic status state (przed_czasem, punktualny, opozniony, przerwa, brak_linii)
    if (filterStatusState !== 'all') {
      activeVehicles = activeVehicles.filter(v => v.statusState === filterStatusState);
    }

    // Filter by Custom Vehicles & Automatic Scan Eye Filter (when active in Main Button Admin config)
    if (mainButtonConfig?.customVehicleFilterActive) {
      activeVehicles = activeVehicles.filter(v => isVehicleMatchedByEyeFilter(v));
    }

    // Filter for "show only selected vehicle" if selected
    if (showOnlySelectedVehicle && selectedVehicleId) {
      activeVehicles = activeVehicles.filter(v => v.id === selectedVehicleId);
    }

    // Hide the selected vehicle from the map when viewing course stops (offline/scheduled course view)
    if (vehicleSubPage === 'course_stops' && selectedVehicle?.id) {
      activeVehicles = activeVehicles.filter(v => v.id !== selectedVehicle.id);
    }

    // Filter out historic vehicles that have finished their course (isNoCourse, brak_linii, or no course) so they don't stay on the map
    activeVehicles = activeVehicles.filter(v => {
      const isHist = (
        (historicVehicles || []).some((assignment: any) => {
          const vLine = String(v.lineId).trim().toLowerCase();
          const vBrig = String(v.brigade).trim().toLowerCase();
          const targetLine = String(assignment.line || '').trim().toLowerCase();
          const targetBrig = String(assignment.brigade || '').trim().toLowerCase();
          return vLine === targetLine && vBrig === targetBrig;
        })
      );

      if (isHist) {
        const isFinished = v.isNoCourse || v.statusState === 'brak_linii' || !v.lineId || v.lineId === 'brak';
        if (isFinished) {
          return false;
        }
      }
      return true;
    });

    // Filter out offline vehicles without GPS (excluding dummy vehicles) so they don't appear as phantom markers
    activeVehicles = activeVehicles.filter(v => {
      const isOfflineNoGps = Boolean(
        v.isOffline ||
        (v as any).isNoGps ||
        (v as any).isGpsOffline ||
        v.id === 'offline-course' ||
        v.direction === 'Pojazd nie nadaje GPS w tym momencie'
      );
      const isDummy = Boolean(
        v.isDummy ||
        v.isSimulated ||
        String(v.id || '').startsWith('dummy') ||
        String(v.id || '').startsWith('sim_')
      );
      if (isOfflineNoGps && !isDummy) {
        return false;
      }
      return true;
    });

    // Defensive check: Ensure every vehicle has valid numeric coordinates
    activeVehicles = activeVehicles.filter(v => {
      const lat = Number(v.lat);
      const lng = Number(v.lng ?? (v as any).lon ?? (v as any).longitude);
      return typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng) && lat !== 0 && lng !== 0;
    });

    // Filter by viewport bounds for performance (always keep selected vehicle)
    if (currentBounds) {
      activeVehicles = activeVehicles.filter(v => 
        v.id === selectedVehicleId || currentBounds.contains([v.lat, v.lng ?? (v as any).lon ?? (v as any).longitude])
      );
    }

    // High performance zoom cap: when zoomed out very far (zoom < 10), only show selected vehicle (except regional train routes)
    const zoomLimit = 10;
    if (zoom < zoomLimit) {
      activeVehicles = activeVehicles.filter(v => v.id === selectedVehicleId);
    }

    // List of active IDs in this tick
    const activeIds = new Set(activeVehicles.map(v => v.id));

    // 1. Remove markers of vehicles that are no longer active
    Object.keys(markersRef.current).forEach(id => {
      if (!activeIds.has(id)) {
        mapRef.current?.removeLayer(markersRef.current[id]);
        delete markersRef.current[id];
      }
    });

    // 2. Add or update active vehicle markers
    activeVehicles.forEach(vehicle => {
      const line = LINES[vehicle.lineId] || Object.values(LINES).find(l => l.name === vehicle.lineId);
      const lineName = line?.name || vehicle.lineId;
      const lineColor = getCustomLineColor(lineName);
      const tramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_tram_color=([^;]+)/) : null;
      const defaultTramColor = '#F7941F';
      const customTram = customTramColor || (tramMatch ? decodeURIComponent(tramMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_tram_color')) || defaultTramColor);
      const busMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_bus_color=([^;]+)/) : null;
      const defaultBusColor = '#bd202e';
      const customBus = customBusColor || (busMatch ? decodeURIComponent(busMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_bus_color')) || defaultBusColor);
      const nightMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_night_color=([^;]+)/) : null;
      const customNight = customNightColor || (nightMatch ? decodeURIComponent(nightMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_night_color')) || '#000000');
      const delayText = vehicle.delayMinutes >= 2 
        ? `+${vehicle.delayMinutes} min` 
        : vehicle.delayMinutes < 0 
          ? `${vehicle.delayMinutes} min` 
          : (language === 'en' ? 'On time' : 'O czasie');

      // Determine the delay state color
      let statusColor: 'green' | 'red' | 'blue' = 'green';
      if (vehicle.delayMinutes >= 2) {
        statusColor = 'red';
      } else if (vehicle.delayMinutes < 0) {
        statusColor = 'blue';
      }

      // Apply inverted punctuality setting if active
      if (invertedPunctuality) {
        if (statusColor === 'red') {
          statusColor = 'green';
        } else if (statusColor === 'green') {
          statusColor = 'red';
        }
      }

      // Tailwind class for status colors
      const delayBg = statusColor === 'red' 
        ? 'bg-rose-500' 
        : statusColor === 'blue' 
          ? 'bg-sky-500' 
          : 'bg-emerald-500';

      const delayColorText = colorMarkersByDelay
        ? 'text-white'
        : (statusColor === 'red'
          ? 'text-rose-400'
          : statusColor === 'blue'
            ? 'text-sky-400'
            : 'text-emerald-400');

      // Granular 10-level Tristar delay color scale
      let statusHex = '#10b981'; // Green default (0-2 min delay)
      
      if (vehicle.delayMinutes === undefined || vehicle.delayMinutes === null) {
        statusHex = '#64748b'; // Gray (Brak danych)
      } else if (vehicle.delayMinutes <= -2) {
        statusHex = '#2563eb'; // Dark Blue (Od 2 min przyspieszenia)
      } else if (vehicle.delayMinutes < 0) {
        statusHex = '#38bdf8'; // Light Blue (Do 2 min przyspieszenia)
      } else if (vehicle.delayMinutes >= 0 && vehicle.delayMinutes < 2) {
        statusHex = '#10b981'; // Green (Punktualny 0-2 min)
      } else if (vehicle.delayMinutes >= 2 && vehicle.delayMinutes < 5) {
        statusHex = '#eab308'; // Yellow (Od 2 do 5 min opóźnienia)
      } else if (vehicle.delayMinutes >= 5 && vehicle.delayMinutes < 10) {
        statusHex = '#f97316'; // Orange (Od 5 do 10 min opóźnienia)
      } else if (vehicle.delayMinutes >= 10 && vehicle.delayMinutes < 15) {
        statusHex = '#ef4444'; // Red (Od 10 do 14 min opóźnienia)
      } else if (vehicle.delayMinutes >= 15 && vehicle.delayMinutes < 20) {
        statusHex = '#991b1b'; // Dark Red (Od 15 do 19 min opóźnienia)
      } else if (vehicle.delayMinutes >= 20 && vehicle.delayMinutes < 26) {
        statusHex = '#800020'; // Burgundy / Bordowy (Od 20 do 25 min opóźnienia)
      } else if (vehicle.delayMinutes >= 26) {
        statusHex = '#000000'; // Black / Czarny (Od 26 min opóźnienia i więcej)
      }

      const isLt2026 = (
        (historicVehicles || []).some((assignment: any) => {
          const vLine = String(vehicle.lineId).trim().toLowerCase();
          const vBrig = String(vehicle.brigade).trim().toLowerCase();
          const targetLine = String(assignment.line || '').trim().toLowerCase();
          const targetBrig = String(assignment.brigade || '').trim().toLowerCase();
          return vLine === targetLine && vBrig === targetBrig;
        })
      );

      const customVehicleConfig = getVehicleConfig(vehicle.sideNumber, vehicleConfigs);
      const customVehicleColor = customVehicleConfig?.color;

      const isSeasonalLine = SEASONAL_LINE_IDS.includes(String(lineName).trim());
      const seasonalMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_seasonal_color=([^;]+)/) : null;
      const customSeasonal = seasonalMatch ? decodeURIComponent(seasonalMatch[1]) : '#38bdf8';

      const customRouteOrVehicleColor = (vehicle as any).customColor || getCustomLineColor(lineName);
      const lineSpecificColor = customRouteOrVehicleColor || LINES[lineName]?.color || (isSeasonalLine ? customSeasonal : (isNightLine(lineName) ? customNight : null));

      const isOfflineVeh = vehicle.isOffline || vehicle.isNoGps || vehicle.isDummy || vehicle.id === 'offline-course';
      let baseLineOrTypeColor = customVehicleColor || lineSpecificColor;
      if (!baseLineOrTypeColor) {
        if (selectedCity === 'Roma' || vehicle.cityName === 'Roma' || vehicle.regionId === 'rome') {
          if (vehicle.type === 'tram') {
            baseLineOrTypeColor = '#16a34a';
          } else if (vehicle.type === 'metro') {
            baseLineOrTypeColor = lineName === 'A' ? '#e11d48' : lineName === 'B' ? '#2563eb' : lineName === 'C' ? '#16a34a' : '#ef4444';
          } else if ((vehicle.type as string) === 'trolley' || (vehicle.type as string) === 'trolleybus' || (vehicle as any).vehicleType === 'trolleybus' || (vehicle as any).type === 'trolleybus') {
            baseLineOrTypeColor = '#0284c7';
          } else {
            baseLineOrTypeColor = '#b91c1c';
          }
        } else if (selectedCity === 'Milano' || vehicle.cityName === 'Milano' || vehicle.regionId === 'milano') {
          if (vehicle.type === 'tram') {
            baseLineOrTypeColor = '#f59e0b';
          } else if (vehicle.type === 'metro') {
            baseLineOrTypeColor = lineName === 'M1' ? '#dc2626' : lineName === 'M2' ? '#16a34a' : lineName === 'M3' ? '#eab308' : lineName === 'M4' ? '#2563eb' : lineName === 'M5' ? '#7c3aed' : '#ef4444';
          } else if ((vehicle.type as string) === 'trolley' || (vehicle.type as string) === 'trolleybus' || (vehicle as any).vehicleType === 'trolleybus' || (vehicle as any).type === 'trolleybus') {
            baseLineOrTypeColor = '#065f46';
          } else {
            baseLineOrTypeColor = '#047857';
          }
        } else if (selectedCity === 'Ostrawa' || vehicle.cityName === 'Ostrawa' || vehicle.regionId === 'ostrava') {
          baseLineOrTypeColor = (vehicle as any).color || '#009ad5';
        } else {
          baseLineOrTypeColor = isLt2026 ? '#7c2d12' : (
            vehicle.type === 'metro'
              ? (lineName === 'A' ? '#00A562' : lineName === 'B' ? '#F8B322' : lineName === 'C' ? '#CF003D' : '#888888')
              : (vehicle.type === 'tram' ? customTram : (vehicle.type === 'train' ? '#10b981' : customBus))
          );
        }
      }

      const markerColor = (vehicle.isNoCourse || vehicle.statusState === 'brak_linii') ? '#6b7280' : (
        isOfflineVeh 
          ? baseLineOrTypeColor 
          : (colorMarkersByDelay ? statusHex : baseLineOrTypeColor)
      );

      const pulseStyle = vehicle.speed > 0 ? 'animate-pulse' : '';

      // Respect dontMinimizeMarkers: if true, isSimpleDot is always false (markers remain full size)
      const isSimpleDot = !dontMinimizeMarkers && zoom < 15;
      
      const isSelected = !!(
        selectedVehicleId === vehicle.id || 
        (selectedVehicle && selectedVehicle.id === vehicle.id) ||
        (trackedVehicleFromStopPanel && trackedVehicleFromStopPanel.id === vehicle.id)
      );

      // Calculate angle of movement for marker rotation
      // Direction arrow only from a real bearing: API/GTFS-RT bearing,
      // shape bearing from the server, or the movement-derived angle.
      // Unknown direction (null, or legacy 0 on a standing vehicle) must
      // not render as a fake north arrow.
      let vehicleComputedAngle = 0;
      let hasVehicleAngle = false;
      const validBearing = (b: any) =>
        typeof b === 'number' && !isNaN(b) && (b !== 0 || (vehicle.speed || 0) > 0);
      if (validBearing(vehicle.bearing)) {
        vehicleComputedAngle = ((vehicle.bearing as number) % 360 + 360) % 360;
        hasVehicleAngle = true;
      } else if (validBearing((vehicle as any).heading)) {
        vehicleComputedAngle = ((vehicle as any).heading % 360 + 360) % 360;
        hasVehicleAngle = true;
      } else if (validBearing((vehicle as any).angle)) {
        vehicleComputedAngle = ((vehicle as any).angle % 360 + 360) % 360;
        hasVehicleAngle = true;
      } else if (vehicleAnglesRef.current && typeof vehicleAnglesRef.current[vehicle.id] === 'number') {
        vehicleComputedAngle = vehicleAnglesRef.current[vehicle.id];
        hasVehicleAngle = true;
      } else if (line && line.path && line.path.length >= 2 && vehicle.pathIndex !== undefined) {
        const idx = typeof vehicle.pathIndex === 'number' ? vehicle.pathIndex : 0;
        let nextIdx = vehicle.movingForward ? idx + 1 : idx - 1;
        if (nextIdx >= line.path.length) nextIdx = line.path.length - 2;
        if (nextIdx < 0) nextIdx = 1;

        const curr = line.path[idx];
        const next = line.path[nextIdx];
        if (curr && next) {
          const dy = next[0] - curr[0];
          const dx = (next[1] - curr[1]) * Math.cos((curr[0] * Math.PI) / 180);
          if (Math.abs(dy) > 0.000001 || Math.abs(dx) > 0.000001) {
            vehicleComputedAngle = (Math.atan2(dx, dy) * (180 / Math.PI) + 360) % 360;
            hasVehicleAngle = true;
          }
        }
      }

      if (hasVehicleAngle) {
        vehicleAnglesRef.current[vehicle.id] = Math.round(vehicleComputedAngle);
      }

      const isEstimated = (vehicle as any).sourceQuality === 'estimated' || (vehicle as any).estimated === true;
      const visualState = `${isEstimated}_${isSimpleDot}_${vehicle.delayMinutes}_${vehicle.speed}_${zoom}_${roundMarkers}_${showSideNumber}_${showBrigadeNumber}_${showDelay}_${colorMarkersByDelay}_${dontMinimizeMarkers}_${invertedPunctuality}_${language}_${alwaysShowHoverInfo}_${showVehicleLabels}_${markerColor}_${selectedVehicleId || ''}_${isSelected ? 'sel' : 'not'}_${hasVehicleAngle ? Math.round(vehicleComputedAngle) : 'noangle'}_${vehicle.lat}_${vehicle.lng}`;

      let markerHtml = '';
      let iconSize: [number, number] = [80, 40];
      let iconAnchor: [number, number] = [40, 40];

      const delayTextShort = vehicle.delayMinutes >= 2 
        ? `+${vehicle.delayMinutes}` 
        : vehicle.delayMinutes < 0 
          ? `${vehicle.delayMinutes}` 
          : '0';

      if (isSimpleDot) {
        // Simple dot responsive sizes:
        let dotSizeClass = 'h-2 w-2';
        let glowSizeClass = 'h-3 w-3';
        let containerSize = 12;
        
        if (zoom <= 11) {
          dotSizeClass = 'h-1.5 w-1.5';
          glowSizeClass = 'h-2 w-2';
          containerSize = 8;
        } else if (zoom === 12) {
          dotSizeClass = 'h-2 w-2';
          glowSizeClass = 'h-2.5 w-2.5';
          containerSize = 10;
        } else if (zoom === 13) {
          dotSizeClass = 'h-2.5 w-2.5';
          glowSizeClass = 'h-3.5 w-3.5';
          containerSize = 12;
        } else if (zoom === 14) {
          dotSizeClass = 'h-3 w-3';
          glowSizeClass = 'h-4 w-4';
          containerSize = 14;
        }

        if (vehicle.type === 'train') {
          // Normal size for trains
          dotSizeClass = 'h-3 w-3';
          glowSizeClass = 'h-4 w-4';
        }

        const dotColor = (vehicle.isNoCourse || vehicle.statusState === 'brak_linii') ? '#6b7280' : (
          colorMarkersByDelay ? statusHex : (
            customVehicleColor || lineSpecificColor || (
              vehicle.type === 'tram' ? customTram : (vehicle.type === 'train' ? '#10b981' : customBus)
            )
          )
        );

        if (isSelected) {
          const pad = 16;
          iconSize = [containerSize + pad, containerSize + pad];
          iconAnchor = [(containerSize + pad) / 2, (containerSize + pad) / 2];
          
          markerHtml = `
            <div class="relative flex items-center justify-center pointer-events-auto" style="width: ${containerSize + pad}px; height: ${containerSize + pad}px;" id="vehicle-${vehicle.id}">
              <!-- Selection ring -->
              <div class="absolute rounded-full animate-ping pointer-events-none" style="width: ${containerSize + 10}px; height: ${containerSize + 10}px; border: 2.5px solid ${isLightUi ? '#bd202e' : '#eab308'}; opacity: 0.85;"></div>
              <!-- Glow background -->
              <div class="absolute rounded-full pointer-events-none" style="width: ${containerSize + pad}px; height: ${containerSize + pad}px; background-color: ${dotColor}; opacity: 0.55; filter: blur(3px);"></div>
              <!-- Small colored dot -->
              <div class="${dotSizeClass} rounded-full border-2 ${isLightUi ? 'border-slate-900' : 'border-white'} shadow-xl scale-125 z-10" style="background-color: ${dotColor}"></div>
            </div>
          `;
        } else {
          iconSize = [containerSize, containerSize];
          iconAnchor = [containerSize / 2, containerSize / 2];
          
          if (zoom <= 12) {
            // Ultra-lightweight node without CSS filters or animations to eliminate zoom lag
            markerHtml = `
              <div class="relative flex items-center justify-center pointer-events-auto" style="width: ${containerSize}px; height: ${containerSize}px;" id="vehicle-${vehicle.id}">
                <div class="${dotSizeClass} rounded-full border border-white/90 shadow-xs" style="background-color: ${dotColor}"></div>
              </div>
            `;
          } else {
            markerHtml = `
              <div class="relative flex items-center justify-center pointer-events-auto" style="width: ${containerSize}px; height: ${containerSize}px;" id="vehicle-${vehicle.id}">
                <!-- Glow background in vehicle color -->
                <div class="absolute ${glowSizeClass} rounded-full ${pulseStyle} blur-[1px] scale-125 pointer-events-none" style="background-color: ${dotColor}; opacity: 0.4;"></div>
                <!-- Small colored dot -->
                <div class="${dotSizeClass} rounded-full border border-white/95 shadow-md" style="background-color: ${dotColor}"></div>
              </div>
            `;
          }
        }
      } else if (roundMarkers) {
        // Teardrop markers: okrągłe znaczniki uproszczone w kształcie łezki skierowanej w lewy dół z ciemniejszą obwódką
        let scale = 1.0;
        if (zoom === 15) scale = 0.82;
        else if (zoom === 16) scale = 0.95;
        else if (zoom === 17) scale = 1.1;
        else if (zoom >= 18) scale = 1.25;
        if (zoom < 15) scale = 0.75; // scale for low-zoom when not minimized

        iconSize = [Math.round(90 * scale), Math.round(64 * scale)];
        iconAnchor = [Math.round(45 * scale), Math.round(32 * scale)];

        const delayTextShort = vehicle.delayMinutes >= 2 
          ? `+${vehicle.delayMinutes}` 
          : vehicle.delayMinutes < 0 
            ? `${vehicle.delayMinutes}` 
            : '0';

        const hasExtraInfo = showVehicleLabels && (showSideNumber || showBrigadeNumber || (showDelay && vehicle.delayMinutes !== 0));

        // Calculate angle of movement
        const angle = vehicleComputedAngle;

        let crosshairColor = '#10B981'; // green for punctual
        if (vehicle.delayMinutes >= 2) {
          crosshairColor = '#EF4444'; // red for delayed
        } else if (vehicle.delayMinutes < 0) {
          crosshairColor = '#06B6D4'; // cyan/blue for accelerated
        } else if (vehicle.statusState === 'przerwa') {
          crosshairColor = '#F59E0B'; // amber for break
        } else if (vehicle.statusState === 'brak_linii') {
          crosshairColor = '#6B7280'; // gray for technical run
        }

        const selectedEffects = isSelected ? `
          <div class="absolute w-12 h-12 flex items-center justify-center pointer-events-none z-0">
            <div class="map-pulsing-highlight" style="border: 2.5px solid ${isLightUi ? '#bd202e' : '#eab308'}; opacity: 0.85;"></div>
          </div>
        ` : '';
        
        // Read custom historic border color if it is LT2026 / historic vehicle
        const histTramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_historic_tram_border=([^;]+)/) : null;
        const customHistoricTramBorder = histTramMatch ? decodeURIComponent(histTramMatch[1]) : '#facc15';

        const histBusMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_historic_bus_border=([^;]+)/) : null;
        const customHistoricBusBorder = histBusMatch ? decodeURIComponent(histBusMatch[1]) : '#dc2626';

        const historicBorderColor = vehicle.type === 'tram' ? customHistoricTramBorder : customHistoricBusBorder;

        const darkerColor = isLt2026 ? historicBorderColor : darkenColor(markerColor, 22);

        markerHtml = `
          <div class="relative flex flex-col items-center justify-center transition-all duration-200 pointer-events-auto" style="transform: scale(${scale}); transform-origin: center center;" id="vehicle-${vehicle.id}">
            <!-- Curved Wi-Fi GPS waves in the background behind the bus/vehicle -->
            <div class="absolute w-12 h-12 -top-1 flex items-center justify-center pointer-events-none select-none z-0 opacity-40">
              <svg class="w-10 h-10 animate-pulse" style="color: ${markerColor}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M5 12a10 10 0 0 1 14 0" />
                <path d="M8.5 15.5a5 5 0 0 1 7 0" />
                <path d="M12 19h.01" />
              </svg>
            </div>

            <!-- Glowing Aura in vehicle color -->
            <div class="absolute h-9 w-9 rounded-full ${pulseStyle} blur-sm pointer-events-none z-0" style="background-color: ${markerColor}; opacity: 0.25;"></div>
            
            ${selectedEffects}

            <!-- Teardrop shape pin pointing in the direction of travel -->
            <div class="relative w-9.5 h-9.5 flex items-center justify-center z-10">
              <!-- Shadow layer rotated/translated underneath the pin -->
              <div class="absolute inset-0 bg-black/35 blur-[2.2px]" style="${hasVehicleAngle ? `border-radius: 50% 50% 50% 0; transform: rotate(${angle + 135}deg) translate(2.5px, 2.5px);` : 'border-radius: 50%; transform: translate(2.5px, 2.5px);'}"></div>
              
              <!-- Background droplet with darker border -->
              <div class="absolute inset-0 border-[2.8px]" 
                   style="${hasVehicleAngle ? `border-radius: 50% 50% 50% 0; transform: rotate(${angle + 135}deg);` : 'border-radius: 50%;'} background-color: ${markerColor}; border-color: ${darkerColor}; ${isSelected ? `box-shadow: 0 0 12px ${markerColor}; border-color: #ffffff;` : ''}">
              </div>
              
              <!-- Upright line name text inside -->
              <div class="absolute inset-0 flex items-center justify-center font-black font-display text-[9px] text-white tracking-tight select-none z-10 px-0.5 text-center leading-none">
                ${`${lineName || '∅'}${showBrigadeNumber && vehicle.brigade ? `/${vehicle.brigade}` : ''}`}
              </div>


            </div>

            <!-- Label block below the round coin -->
            ${(((showSideNumber && vehicle.sideNumber) || showDelay) ? `
              <div class="mt-1 flex flex-col items-center justify-center pointer-events-auto cursor-pointer select-none z-15">
                ${showSideNumber && vehicle.sideNumber ? `
                  <span class="text-[9px] font-extrabold text-white tracking-tight whitespace-nowrap" style="text-shadow: 0 1px 3px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,1);">#${cleanSideNumber(vehicle.sideNumber)}</span>
                ` : ''}
                ${showDelay ? `
                  <span class="text-[8px] font-black ${delayColorText} whitespace-nowrap">${delayTextShort}</span>
                ` : ''}
              </div>
            ` : '')}
          </div>
        `;
      } else {
        // Detailed pin markup scaled reactively by zoom - horizontal pill style from photo!
        let scale = 1.0;
        if (zoom === 15) scale = 0.82;
        else if (zoom === 16) scale = 0.95;
        else if (zoom === 17) scale = 1.1;
        else if (zoom >= 18) scale = 1.25;
        if (zoom < 15) scale = 0.75; // scale for low-zoom when not minimized

        // Generous bounding box for the auto-expanding pill, centered perfectly
        iconSize = [240, 44];
        iconAnchor = [120, 22];

        // Calculate angle of movement
        const angle = vehicleComputedAngle;

        const vehicleIconSvg = vehicle.type === 'tram' ? `
          <svg class="w-3.5 h-3.5 shrink-0 flex items-center justify-center text-white" viewBox="0 0 24 24" fill="currentColor" style="color: #ffffff !important;"><path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" /></svg>
        ` : (vehicle.type === 'train' ? `
          <svg class="w-3.5 h-3.5 shrink-0 flex items-center justify-center text-white" viewBox="0 0 24 24" fill="currentColor" style="color: #ffffff !important;"><path d="M12 2c-4.42 0-8 .5-8 4v10c0 1.5 1 2.5 2.5 2.5L5 20.5v.5h14v-.5l-1.5-2c1.5 0 2.5-1 2.5-2.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm4.5-6H6V6h6v5zm6 0h-5V6h5v5zm-2.5 6c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" /></svg>
        ` : (vehicle.type === 'metro' ? `
          <svg class="w-3.5 h-3.5 shrink-0 flex items-center justify-center text-white" viewBox="0 0 24 24" fill="currentColor" style="color: #ffffff !important;"><path d="M12 2c-4.42 0-8 .5-8 4v10c0 1.5 1 2.5 2.5 2.5L5 20.5v.5h14v-.5l-1.5-2c1.5 0 2.5-1 2.5-2.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm4.5-6H6V6h6v5zm6 0h-5V6h5v5zm-2.5 6c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>
        ` : `
          <svg class="w-3.5 h-3.5 shrink-0 flex items-center justify-center text-white" viewBox="0 0 24 24" fill="currentColor" style="color: #ffffff !important;"><path d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>
        `));

        let crosshairColor = '#10B981'; // green for punctual
        if (vehicle.delayMinutes >= 2) {
          crosshairColor = '#EF4444'; // red for delayed
        } else if (vehicle.delayMinutes < 0) {
          crosshairColor = '#06B6D4'; // cyan/blue for accelerated
        } else if (vehicle.statusState === 'przerwa') {
          crosshairColor = '#F59E0B'; // amber for break
        } else if (vehicle.statusState === 'brak_linii') {
          crosshairColor = '#6B7280'; // gray for technical run
        }

        const extraPillStyle = isSelected
          ? 'border-2 scale-110'
          : isEstimated
            ? 'border-2 border-dashed border-white/80'
            : 'border border-white/15';
        
        const selectedEffectsPill = isSelected ? `
          <div class="absolute w-14 h-14 flex items-center justify-center pointer-events-none" style="z-index: 1;">
            <div class="map-pulsing-highlight" style="border: 2.5px solid ${isLightUi ? '#bd202e' : '#eab308'}; opacity: 0.85;"></div>
          </div>
        ` : '';

        markerHtml = `
          <div class="relative flex flex-col items-center justify-center w-full h-full pointer-events-auto cursor-pointer" id="vehicle-${vehicle.id}">
            <!-- Curved Wi-Fi GPS waves in the background behind the bus/vehicle -->
            <div class="absolute w-12 h-12 flex items-center justify-center pointer-events-none select-none z-0 opacity-60">
              <svg class="w-10 h-10 animate-pulse" style="color: ${markerColor}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M5 12a10 10 0 0 1 14 0" />
                <path d="M8.5 15.5a5 5 0 0 1 7 0" />
                <path d="M12 19h.01" />
              </svg>
            </div>

            <!-- Glowing Aura in vehicle color -->
            <div class="absolute w-8 h-8 rounded-full ${pulseStyle} blur-sm scale-125 pointer-events-none" style="background-color: ${markerColor}; opacity: 0.35; z-index: 1;"></div>
            
            ${selectedEffectsPill}

            <!-- Outer vehicle pill with solid background in vehicle color - perfectly self-expanding -->
            <div class="relative flex items-center justify-center gap-1.5 shadow-2xl h-[22px] px-2 rounded-lg text-[9.5px] font-extrabold whitespace-nowrap hover:scale-105 z-10 pointer-events-auto text-white ${extraPillStyle}" style="background-color: ${markerColor}; color: #ffffff !important; transform: scale(${scale}); transform-origin: center center; ${isSelected ? `border-color: ${markerColor}; box-shadow: 0 0 12px ${markerColor};` : ''}">
              ${hasVehicleAngle ? `
              <!-- Directional arrow rotated by computed angle -->
              <div class="flex items-center justify-center shrink-0 text-white" style="transform: rotate(${angle}deg); transform-origin: center center; color: #ffffff !important;">
                <svg class="h-3 w-3 transition-transform duration-300" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" style="color: #ffffff !important;">
                  <line x1="12" y1="5" x2="12" y2="19" stroke="#ffffff"></line>
                  <polyline points="19 12 12 5 5 12" stroke="#ffffff"></polyline>
                </svg>
              </div>
              ` : ''}
              
              <!-- Vehicle Icon (TRAM / BUS) or Solaris logo -->
              <div class="flex items-center justify-center shrink-0 text-white" style="color: #ffffff !important;">
                ${customVehicleConfig?.showAlbatrosLogo ? `
                  <div class="flex items-center justify-center shrink-0" style="width: 25px; height: 11px; margin-right: 1px;">
                    <svg class="w-full h-full text-white" viewBox="0 0 335 152" fill="currentColor">
                      <path d="m284.83 83.38c0 0 1.66-2.55 2.17-4.27 0.66-2.25 0.76-5.01-0.54-8.25q-0.22-0.51-0.46-1.02-0.25-0.5-0.52-0.98-0.28-0.49-0.59-0.95-0.31-0.47-0.64-0.92-0.39-0.51-0.8-1.01-0.41-0.5-0.84-0.97-0.44-0.48-0.89-0.93-0.46-0.45-0.94-0.88-0.48-0.44-0.97-0.87-0.5-0.42-1.01-0.83-0.51-0.41-1.03-0.81-0.52-0.39-1.05-0.77-0.47-0.33-0.95-0.66-0.48-0.32-0.97-0.64-0.49-0.31-0.98-0.61-0.49-0.3-1-0.6-0.72-0.42-1.44-0.83-0.73-0.41-1.47-0.8-0.74-0.4-1.48-0.78-0.75-0.38-1.5-0.74-0.74-0.36-1.48-0.7-0.74-0.34-1.49-0.66-0.75-0.33-1.51-0.64-0.75-0.32-1.52-0.62-1.16-0.46-2.33-0.91-1.16-0.45-2.34-0.88-1.18-0.42-2.36-0.83-1.18-0.41-2.37-0.8-1.2-0.4-2.41-0.77-1.21-0.36-2.42-0.7-1.22-0.34-2.45-0.66-1.22-0.31-2.45-0.59c-4.7-1.07-9.37-2.05-13.88-2.92-4.38-0.83-8.63-1.71-12.6-2.29q-0.45-0.06-0.9-0.11-0.44-0.06-0.89-0.11-0.45-0.05-0.9-0.09-0.46-0.04-0.91-0.08-0.47-0.04-0.93-0.09-0.47-0.04-0.94-0.09-0.47-0.05-0.94-0.11-0.47-0.05-0.94-0.11c-6.25-0.84-12.79-1.21-19.28-1.51q-2.34-0.11-4.69-0.19-2.35-0.08-4.7-0.13-2.35-0.05-4.7-0.07-2.35-0.02-4.7-0.01c-3.77 0-7.33 0.01-10.6 0.08-3.25 0.07-6.19 0.21-8.7 0.45-1.72 0.17-3.23 0.23-4.55 0.29q-1.53 0.05-2.71 0.16c-1.58 0.15-2.77 0.26-3.66 0.32l171.51 75.75 1.59 0.7c-3.95 3.27-8.32 5.89-12.82 8.29-4.53 2.41-9.15 4.59-12.84 6.29-1.45 0.67-3.19 1.42-5 2.17q-0.74 0.31-1.49 0.61-0.74 0.31-1.49 0.61-0.75 0.3-1.5 0.59-0.74 0.29-1.5 0.58-1.3 0.5-2.6 0.98-1.31 0.48-2.62 0.94-1.32 0.46-2.64 0.9-1.32 0.43-2.64 0.85-6.5 2.08-13.07 3.82-6.6 1.75-13.26 3.08c-29.67 5.86-62.07 8.48-93.92 6.67-28.9-1.64-57.35-6.91-82.91-16.71q-2.31-0.88-4.61-1.82-2.29-0.94-4.56-1.93-2.27-0.99-4.52-2.04-2.24-1.04-4.46-2.14c-5.28-2.61-10.4-5.47-14.89-8.45-4.73-3.14-9.32-6.66-13.43-10.65-4.12-3.99-7.77-8.47-10.63-13.51q-0.46-0.81-0.89-1.63-0.12-0.23-0.24-0.46-0.11-0.23-0.23-0.46-0.11-0.23-0.22-0.46-0.1-0.23-0.21-0.47-0.12-0.27-0.23-0.54-0.12-0.27-0.24-0.55-0.11-0.27-0.22-0.55-0.11-0.27-0.22-0.55-0.12-0.29-0.23-0.59-0.11-0.3-0.21-0.6-0.11-0.29-0.21-0.59-0.1-0.3-0.19-0.61l-0.02-0.04c-0.48-1.55-0.85-2.76-1.13-4.81-0.95-6.91 0.17-13.12 2.52-18.91 1.77-4.35 7.05-12.4 7.05-12.4l40.88 17.93c0 0-2.83 5.94-1.91 10q0.15 0.66 0.36 1.31 0.21 0.65 0.48 1.28 0.27 0.62 0.59 1.22 0.32 0.61 0.69 1.18c1.13 1.76 2.73 3.59 4.99 5.47 3.8 3.16 8.03 5.75 12.28 7.88q1.51 0.74 3.05 1.44 1.53 0.69 3.09 1.34 1.56 0.64 3.13 1.23 1.58 0.6 3.18 1.14 1.77 0.6 3.55 1.17 1.78 0.56 3.58 1.09 1.79 0.52 3.6 1.01 1.81 0.48 3.62 0.92 0.87 0.22 1.35 0.34c1.8 0.49 4.91 1.24 10.09 2.17 5.19 0.93 12.5 2.05 22.74 3.29q2.08 0.24 4.16 0.45 2.09 0.2 4.18 0.37 2.09 0.17 4.18 0.31 2.09 0.13 4.18 0.23c5.67 0.28 11.29 0.42 16.54 0.49 4.72 0.06 9.14 0.09 13.1 0.04 3.93-0.05 7.42-0.18 10.29-0.42q1.26-0.11 2.52-0.21 1.27-0.1 2.53-0.18 1.27-0.09 2.54-0.17 1.26-0.07 2.53-0.13l-171.56-75.43-1.08-0.48 3.79-2.68 0.02-0.01 5.27-3.37 0.03-0.02c0.9-0.51 1.87-1.06 2.84-1.61 1.91-1.09 3.82-2.17 5.6-3.11q0.92-0.48 1.84-0.95 0.92-0.46 1.85-0.91 0.93-0.45 1.86-0.88 0.94-0.44 1.89-0.85 1.35-0.6 2.72-1.19 1.36-0.58 2.73-1.15 1.37-0.57 2.75-1.12 1.38-0.56 2.76-1.1 1.3-0.5 2.61-0.98 1.3-0.48 2.62-0.94 1.31-0.46 2.63-0.89 1.32-0.44 2.65-0.86c23.39-7.46 47.65-11.57 72.13-13.15 24.47-1.57 49.15-0.62 73.35 2.02h0.03l13.39 2.04h0.03c1.31 0.26 2.43 0.46 3.55 0.67 2.38 0.44 4.76 0.88 7.19 1.4q2.76 0.59 5.64 1.26 1.43 0.33 2.86 0.68 1.43 0.35 2.85 0.71 1.42 0.37 2.84 0.75 1.42 0.38 2.83 0.77 0.74 0.2 1.47 0.41 0.73 0.21 1.46 0.43 0.72 0.21 1.45 0.43 0.73 0.22 1.45 0.45c6.38 1.99 12.8 4.21 19.08 6.79 6.27 2.57 12.4 5.5 18.2 8.92 1.16 0.68 2.51 1.48 3.85 2.31 1.38 0.84 2.8 1.75 4.13 2.65 5.04 3.47 10.08 7.46 14.45 12.05 4.39 4.6 8.1 9.79 10.45 15.64 3.32 8.25 3.42 15.9 1.44 23.09-1.66 6.03-8.7 17.18-8.7 17.18z"/>
                    </svg>
                  </div>
                ` : `
                  ${vehicleIconSvg}
                `}
              </div>
              
              <!-- Line, brigade, side number, delay inside colored box -->
              <span class="font-extrabold font-sans text-[10px] leading-none select-none flex items-center text-white" style="color: #ffffff !important;">
                ${`
                  <span>${lineName || (language === 'pl' ? 'Brak kursu' : 'No service')}</span>
                  ${showBrigadeNumber && vehicle.brigade ? `<span class="opacity-75 mx-0.5">/</span><span>${vehicle.brigade}</span>` : ''}
                  ${showSideNumber && vehicle.sideNumber ? `<span class="opacity-75 mx-0.5">/</span><span>${cleanSideNumber(vehicle.sideNumber)}</span>` : ''}
                  ${showDelay ? `<span class="opacity-75 mx-0.5">/</span><span class="font-black" style="color: #ffffff !important;">${delayTextShort}</span>` : ''}
                `}
              </span>
            </div>
          </div>
        `;
      }

      if (isEstimated) {
        markerHtml = `<div style="opacity:0.72;width:100%;height:100%">${markerHtml}</div>`;
      }

      // Generate custom tooltip HTML
      let vehicleTypeLabel = language === 'en' ? 'Bus' : 'Autobus';
      let vehicleTypeIconSvg = '';
      
      const isTrolleybus = (vehicle.type as string) === 'trolleybus' || (vehicle.type as string) === 'trolley' || (vehicle as any).vehicleType === 'trolleybus';
      
      if (vehicle.type === 'tram') {
        vehicleTypeLabel = language === 'en' ? 'Tram' : 'Tramwaj';
        vehicleTypeIconSvg = `
          <svg class="w-4 h-4 text-white" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
          </svg>
        `;
      } else if (vehicle.type === 'train') {
        vehicleTypeLabel = language === 'en' ? 'Train' : 'Pociąg';
        vehicleTypeIconSvg = `
          <svg class="w-4 h-4 text-white" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2c-4.42 0-8 .5-8 4v10c0 1.5 1 2.5 2.5 2.5L5 20.5v.5h14v-.5l-1.5-2c1.5 0 2.5-1 2.5-2.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm4.5-6H6V6h6v5zm6 0h-5V6h5v5zm-2.5 6c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
          </svg>
        `;
      } else if (vehicle.type === 'metro') {
        vehicleTypeLabel = language === 'en' ? 'Metro' : 'Metro';
        vehicleTypeIconSvg = `
          <svg class="w-4 h-4 text-white" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2c-4.42 0-8 .5-8 4v10c0 1.5 1 2.5 2.5 2.5L5 20.5v.5h14v-.5l-1.5-2c1.5 0 2.5-1 2.5-2.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm4.5-6H6V6h6v5zm6 0h-5V6h5v5zm-2.5 6c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
          </svg>
        `;
      } else if (isTrolleybus) {
        vehicleTypeLabel = language === 'en' ? 'Trolleybus' : 'Trolejbus';
        vehicleTypeIconSvg = `
          <svg class="w-3.5 h-3.5 text-white shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5-1.5zm1.5-6H6V6h12v5z"/>
          </svg>
        `;
      } else {
        vehicleTypeLabel = language === 'en' ? 'Bus' : 'Autobus';
        vehicleTypeIconSvg = `
          <svg class="w-3.5 h-3.5 text-white shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5-1.5zm1.5-6H6V6h12v5z"/>
          </svg>
        `;
      }

      const tooltipSpecs = getEnrichedSpecs(vehicle, firebasePhotos, dummyVehicleInfo, vehicleConfigs);
      const vehicleModelText = tooltipSpecs.brand === 'N/A' ? 'N/A' : formatVehicleBrandModel(tooltipSpecs.brand, tooltipSpecs.model);

      let tooltipTopLine = lineName || (language === 'en' ? 'No service' : language === 'cs' ? 'Bez provozu' : 'Brak kursu');
      if (showBrigadeNumber && vehicle.brigade) {
        tooltipTopLine += `/${vehicle.brigade}`;
      }
      if (showDelay && !isOfflineVeh) {
        tooltipTopLine += `/${delayTextShort}`;
      }

      let lastGpsText = '';
      if ((vehicle as any).gpsOffline && (vehicle as any).lastGpsTime) {
        const diffSeconds = Math.max(0, Math.floor((Date.now() - (vehicle as any).lastGpsTime) / 1000));
        const colorClass = diffSeconds > 60 ? 'text-rose-500 font-black' : 'text-amber-500 font-bold';
        if (diffSeconds < 60) {
          lastGpsText = `<span class="${colorClass}">Ostatni GPS: ${diffSeconds}s temu</span>`;
        } else {
          const diffMinutes = Math.floor(diffSeconds / 60);
          const remainingSeconds = diffSeconds % 60;
          lastGpsText = `<span class="${colorClass}">Ostatni GPS: ${diffMinutes}m ${remainingSeconds}s temu</span>`;
        }
      }

      const tooltipHtml = `
        <div class="px-2.5 py-1.5 rounded-xl shadow-md flex items-center gap-2 pointer-events-none select-none border transition-all duration-300 font-sans ${
          isLightUi 
            ? 'bg-white border-slate-200 text-slate-800' 
            : isMidnightUi 
              ? 'bg-[#0f172a] border-[#1e293b] text-white' 
              : isGrayUi 
                ? 'bg-[#292524] border-[#44403c] text-white' 
                : 'bg-zinc-900 border-zinc-800 text-white'
        }" style="font-family: var(--custom-app-font, inherit) !important;">
          <div class="flex items-center justify-center w-5.5 h-5.5 rounded-full text-white shadow-inner shrink-0" style="background-color: ${markerColor}">
            ${vehicleTypeIconSvg.replace('w-4 h-4', 'w-3 h-3').replace('w-3.5 h-3.5', 'w-3 h-3')}
          </div>
          <div class="flex flex-col text-left min-w-0 pr-1 leading-tight">
            <span class="text-[10.5px] font-bold tracking-tight ${isLightUi ? 'text-slate-950' : 'text-slate-100'} flex items-center gap-1.5 font-sans" style="font-family: var(--custom-app-font, inherit) !important;">
              <span>${tooltipTopLine}</span>
            </span>
            <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
              ${showSideNumber && vehicle.sideNumber && !vehicle.isDummy ? `
                <span class="text-[8.5px] opacity-60 font-medium ${isLightUi ? 'text-slate-600' : 'text-slate-300'} font-sans" style="font-family: var(--custom-app-font, inherit) !important;">
                  #${cleanSideNumber(vehicle.sideNumber)}
                </span>
              ` : ''}
              ${lastGpsText ? `
                <span class="text-[8.5px] font-sans" style="font-family: var(--custom-app-font, inherit) !important;">
                  ${lastGpsText}
                </span>
              ` : ''}
              ${isEstimated ? `
                <span class="text-[8.5px] font-bold text-amber-500 font-sans" style="font-family: var(--custom-app-font, inherit) !important;">
                  ${language === 'pl' ? 'pozycja szacowana (nie GPS)' : language === 'cs' ? 'odhadovaná poloha (ne GPS)' : 'estimated position (not GPS)'}
                </span>
              ` : ''}
            </div>
          </div>
          ${customVehicleConfig?.showAlbatrosLogo ? `
          <div class="flex items-center justify-center pl-1 shrink-0" style="width: 22px; height: 10px;">
            <svg class="w-full h-full text-amber-500" viewBox="0 0 335 152" fill="currentColor">
              <path d="m284.83 83.38c0 0 1.66-2.55 2.17-4.27 0.66-2.25 0.76-5.01-0.54-8.25q-0.22-0.51-0.46-1.02-0.25-0.5-0.52-0.98-0.28-0.49-0.59-0.95-0.31-0.47-0.64-0.92-0.39-0.51-0.8-1.01-0.41-0.5-0.84-0.97-0.44-0.48-0.89-0.93-0.46-0.45-0.94-0.88-0.48-0.44-0.97-0.87-0.5-0.42-1.01-0.83-0.51-0.41-1.03-0.81-0.52-0.39-1.05-0.77-0.47-0.33-0.95-0.66-0.48-0.32-0.97-0.64-0.49-0.31-0.98-0.61-0.49-0.3-1-0.6-0.72-0.42-1.44-0.83-0.73-0.41-1.47-0.8-0.74-0.4-1.48-0.78-0.75-0.38-1.5-0.74-0.74-0.36-1.48-0.7-0.74-0.34-1.49-0.66-0.75-0.33-1.51-0.64-0.75-0.32-1.52-0.62-1.16-0.46-2.33-0.91-1.16-0.45-2.34-0.88-1.18-0.42-2.36-0.83-1.18-0.41-2.37-0.8-1.2-0.4-2.41-0.77-1.21-0.36-2.42-0.7-1.22-0.34-2.45-0.66-1.22-0.31-2.45-0.59c-4.7-1.07-9.37-2.05-13.88-2.92-4.38-0.83-8.63-1.71-12.6-2.29q-0.45-0.06-0.9-0.11-0.44-0.06-0.89-0.11-0.45-0.05-0.9-0.09-0.46-0.04-0.91-0.08-0.47-0.04-0.93-0.09-0.47-0.04-0.94-0.09-0.47-0.05-0.94-0.11-0.47-0.05-0.94-0.11c-6.25-0.84-12.79-1.21-19.28-1.51q-2.34-0.11-4.69-0.19-2.35-0.08-4.7-0.13-2.35-0.05-4.7-0.07-2.35-0.02-4.7-0.01c-3.77 0-7.33 0.01-10.6 0.08-3.25 0.07-6.19 0.21-8.7 0.45-1.72 0.17-3.23 0.23-4.55 0.29q-1.53 0.05-2.71 0.16c-1.58 0.15-2.77 0.26-3.66 0.32l171.51 75.75 1.59 0.7c-3.95 3.27-8.32 5.89-12.82 8.29-4.53 2.41-9.15 4.59-12.84 6.29-1.45 0.67-3.19 1.42-5 2.17q-0.74 0.31-1.49 0.61-0.74 0.31-1.49 0.61-0.75 0.3-1.5 0.59-0.74 0.29-1.5 0.58-1.3 0.5-2.6 0.98-1.31 0.48-2.62 0.94-1.32 0.46-2.64 0.9-1.32 0.43-2.64 0.85-6.5 2.08-13.07 3.82-6.6 1.75-13.26 3.08c-29.67 5.86-62.07 8.48-93.92 6.67-28.9-1.64-57.35-6.91-82.91-16.71q-2.31-0.88-4.61-1.82-2.29-0.94-4.56-1.93-2.27-0.99-4.52-2.04-2.24-1.04-4.46-2.14c-5.28-2.61-10.4-5.47-14.89-8.45-4.73-3.14-9.32-6.66-13.43-10.65-4.12-3.99-7.77-8.47-10.63-13.51q-0.46-0.81-0.89-1.63-0.12-0.23-0.24-0.46-0.11-0.23-0.23-0.46-0.11-0.23-0.22-0.46-0.1-0.23-0.21-0.47-0.12-0.27-0.23-0.54-0.12-0.27-0.24-0.55-0.11-0.27-0.22-0.55-0.11-0.27-0.22-0.55-0.12-0.29-0.23-0.59-0.11-0.3-0.21-0.6-0.11-0.29-0.21-0.59-0.1-0.3-0.19-0.61l-0.02-0.04c-0.48-1.55-0.85-2.76-1.13-4.81-0.95-6.91 0.17-13.12 2.52-18.91 1.77-4.35 7.05-12.4 7.05-12.4l40.88 17.93c0 0-2.83 5.94-1.91 10q0.15 0.66 0.36 1.31 0.21 0.65 0.48 1.28 0.27 0.62 0.59 1.22 0.32 0.61 0.69 1.18c1.13 1.76 2.73 3.59 4.99 5.47 3.8 3.16 8.03 5.75 12.28 7.88q1.51 0.74 3.05 1.44 1.53 0.69 3.09 1.34 1.56 0.64 3.13 1.23 1.58 0.6 3.18 1.14 1.77 0.6 3.55 1.17 1.78 0.56 3.58 1.09 1.79 0.52 3.6 1.01 1.81 0.48 3.62 0.92 0.87 0.22 1.35 0.34c1.8 0.49 4.91 1.24 10.09 2.17 5.19 0.93 12.5 2.05 22.74 3.29q2.08 0.24 4.16 0.45 2.09 0.2 4.18 0.37 2.09 0.17 4.18 0.31 2.09 0.13 4.18 0.23c5.67 0.28 11.29 0.42 16.54 0.49 4.72 0.06 9.14 0.09 13.1 0.04 3.93-0.05 7.42-0.18 10.29-0.42q1.26-0.11 2.52-0.21 1.27-0.1 2.53-0.18 1.27-0.09 2.54-0.17 1.26-0.07 2.53-0.13l-171.56-75.43-1.08-0.48 3.79-2.68 0.02-0.01 5.27-3.37 0.03-0.02c0.9-0.51 1.87-1.06 2.84-1.61 1.91-1.09 3.82-2.17 5.6-3.11q0.92-0.48 1.84-0.95 0.92-0.46 1.85-0.91 0.93-0.45 1.86-0.88 0.94-0.44 1.89-0.85 1.35-0.6 2.72-1.19 1.36-0.58 2.73-1.15 1.37-0.57 2.75-1.12 1.38-0.56 2.76-1.1 1.3-0.5 2.61-0.98 1.3-0.48 2.62-0.94 1.31-0.46 2.63-0.89 1.32-0.44 2.65-0.86c23.39-7.46 47.65-11.57 72.13-13.15 24.47-1.57 49.15-0.62 73.35 2.02h0.03l13.39 2.04h0.03c1.31 0.26 2.43 0.46 3.55 0.67 2.38 0.44 4.76 0.88 7.19 1.4q2.76 0.59 5.64 1.26 1.43 0.33 2.86 0.68 1.43 0.35 2.85 0.71 1.42 0.37 2.84 0.75 1.42 0.38 2.83 0.77 0.74 0.2 1.47 0.41 0.73 0.21 1.46 0.43 0.72 0.21 1.45 0.43 0.73 0.22 1.45 0.45c6.38 1.99 12.8 4.21 19.08 6.79 6.27 2.57 12.4 5.5 18.2 8.92 1.16 0.68 2.51 1.48 3.85 2.31 1.38 0.84 2.8 1.75 4.13 2.65 5.04 3.47 10.08 7.46 14.45 12.05 4.39 4.6 8.1 9.79 10.45 15.64 3.32 8.25 3.42 15.9 1.44 23.09-1.66 6.03-8.7 17.18-8.7 17.18z"/>
            </svg>
          </div>
          ` : ''}
        </div>
      `;

      // Determine tooltip offset based on vehicle marker type to place it precisely above
      let tooltipOffset: [number, number] = [0, -4];
      if (roundMarkers) {
        let scale = 1.0;
        if (zoom === 15) scale = 0.82;
        else if (zoom === 16) scale = 0.95;
        else if (zoom === 17) scale = 1.1;
        else if (zoom >= 18) scale = 1.25;
        if (zoom < 15) scale = 0.75;
        tooltipOffset = [0, -Math.round(18 * scale)]; // negative offset to move tooltip UP above round marker
      } else if (zoom >= 15) {
        tooltipOffset = [0, -16]; // negative offset to move tooltip UP above detailed horizontal pill
      }

      const tooltipOptions = {
        direction: 'top' as const,
        permanent: false,
        sticky: false,
        opacity: 1,
        className: 'custom-vehicle-tooltip bg-transparent',
        offset: tooltipOffset
      };

      const customIcon = L.divIcon({
        className: 'custom-vehicle-icon',
        html: markerHtml,
        iconSize: iconSize,
        iconAnchor: iconAnchor
      });

      const shouldShowTooltip = showVehicleLabels && (zoom >= 15 || alwaysShowHoverInfo) && !selectedVehicleId;

      let existingMarker: L.Marker | undefined = markersRef.current[vehicle.id];
      if (existingMarker && (!(existingMarker as any)._map || !existingMarker.getElement() || !(existingMarker as any)._icon)) {
        try {
          existingMarker.remove();
        } catch (e) {}
        delete markersRef.current[vehicle.id];
        existingMarker = undefined;
      }

      if (existingMarker) {
        (existingMarker as any)._vehicleData = vehicle;
        // Smoothly update position if it changed
        const currentLatLng = existingMarker.getLatLng();
        if (currentLatLng.lat !== vehicle.lat || currentLatLng.lng !== vehicle.lng) {
          try {
            existingMarker.setLatLng([vehicle.lat, vehicle.lng]);
          } catch (e) {
            console.warn("Failed to update vehicle marker position:", e);
          }
        }
        
        // Only update icon, event listeners and tooltip if visual state changed
        const markerState = (existingMarker as any)._visualState;
        if (markerState !== visualState) {
          try {
            existingMarker.setIcon(customIcon);
            existingMarker.setZIndexOffset(isSelected ? 50000 : 2000);
            
            existingMarker.off('click');
            existingMarker.on('click', (e) => {
              L.DomEvent.stopPropagation(e);
              try {
                if (existingMarker.isTooltipOpen && existingMarker.isTooltipOpen()) {
                  existingMarker.closeTooltip();
                }
              } catch (e) {}
              const vData = (existingMarker as any)._vehicleData || vehicle;
              handleMarkerProximityClick(vData.lat, vData.lng, { type: 'vehicle', item: vData });
            });
            
            try {
              if (shouldShowTooltip) {
                if ((existingMarker as any).getTooltip && (existingMarker as any).getTooltip()) {
                  existingMarker.setTooltipContent(tooltipHtml);
                } else {
                  existingMarker.bindTooltip(tooltipHtml, tooltipOptions);
                }
              } else {
                if ((existingMarker as any).getTooltip && (existingMarker as any).getTooltip()) {
                  if (existingMarker.isTooltipOpen && existingMarker.isTooltipOpen()) {
                    existingMarker.closeTooltip();
                  }
                  existingMarker.unbindTooltip();
                }
              }
            } catch (e) {}
            (existingMarker as any)._visualState = visualState;
          } catch (e) {
            console.warn("Failed to update vehicle marker visual state:", e);
          }
        }
      } else if (mapRef.current) {
        // Create new marker
        const marker = L.marker([vehicle.lat, vehicle.lng], { icon: customIcon, zIndexOffset: isSelected ? 50000 : 2000, pane: 'vehiclesPane' })
          .addTo(mapRef.current);
          
        (marker as any)._vehicleData = vehicle;
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          try {
            if (marker.isTooltipOpen && marker.isTooltipOpen()) {
              marker.closeTooltip();
            }
          } catch (e) {}
          const vData = (marker as any)._vehicleData || vehicle;
          handleMarkerProximityClick(vData.lat, vData.lng, { type: 'vehicle', item: vData });
        });

        if (shouldShowTooltip) {
          marker.bindTooltip(tooltipHtml, tooltipOptions);
        }

        (marker as any)._visualState = visualState;
        markersRef.current[vehicle.id] = marker;
      }
    });
  }, [
    effectiveVehicles, 
    selectedLineId, 
    zoom, 
    roundMarkers, 
    showSideNumber, 
    showBrigadeNumber, 
    showDelay, 
    colorMarkersByDelay, 
    dontMinimizeMarkers, 
    invertedPunctuality, 
    showOnlySelectedVehicle, 
    selectedVehicleId, 
    alwaysShowHoverInfo,
    showVehicleLabels,
    language,
    theme,
    isLightUi,
    isMidnightUi,
    isGrayUi,
    filterSearchQuery,
    filterVehicleType,
    filterVehicleModel,
    filterStatusState,
    lineChips,
    currentBounds,
    selectedStop,
    departures,
    trackedVehicleFromStopPanel,
    vehicleSubPage,
    selectedVehicle,
    customTramColor,
    customBusColor
  ]);

  return (
    <div id="live_map_panel" className="relative w-full h-full bg-slate-950 overflow-hidden flex flex-col">
      {/* Leaflet Map Canvas Container */}
      <div 
        ref={mapContainerRef} 
        id="leaflet-map-canvas" 
        className="absolute inset-0 w-full h-full z-0 select-none" 
      />

      {/* Brak GPS (Mediolan/Wiedeń) oraz dane nieaktualne (cached/stale) */}
      {(noGps || dataStale) && (
        <div className="absolute top-16 md:top-4 left-1/2 -translate-x-1/2 z-[1014] flex flex-col items-center gap-1.5 pointer-events-none px-2 w-full sm:w-auto">
          {noGps && (
            <div className="bg-amber-500/95 backdrop-blur-md border border-amber-300/60 rounded-full px-4 py-1.5 shadow-[0_10px_25px_rgba(0,0,0,0.45)] flex items-center gap-2 text-slate-950 animate-fade-in max-w-full">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                {language === 'pl' ? 'Brak GPS' : language === 'cs' ? 'Bez GPS' : 'No GPS'}
              </span>
              <span className="text-[11px] font-semibold truncate">
                {language === 'pl'
                  ? 'Brak GPS pojazdów — pokazywane są tylko czasy odjazdów'
                  : language === 'cs'
                    ? 'Bez GPS vozidel — zobrazují se pouze časy odjezdů'
                    : 'No vehicle GPS — only departure times are shown'}
              </span>
            </div>
          )}
          {dataStale && (
            <div className="bg-slate-950/90 backdrop-blur-md border border-amber-500/50 rounded-full px-4 py-1.5 shadow-[0_10px_25px_rgba(0,0,0,0.45)] flex items-center gap-2 text-amber-300 animate-fade-in max-w-full">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span className="text-[11px] font-bold truncate">
                {language === 'pl'
                  ? 'Dane nieaktualne — pokazywana jest ostatnia znana kopia danych'
                  : language === 'cs'
                    ? 'Neaktuální data — zobrazuje se poslední známá kopie dat'
                    : 'Stale data — showing the last known copy of the data'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Barcelona stage 1: honest source legend (trains GPS, AMB estimated, TMB absent) */}
      {selectedCity === 'Barcelona' && (
        <div className="absolute bottom-4 left-4 z-[1014] pointer-events-none max-w-[320px]">
          <div className="bg-slate-950/90 backdrop-blur-md border border-sky-500/40 rounded-2xl px-3.5 py-2.5 shadow-[0_10px_25px_rgba(0,0,0,0.45)] text-slate-100">
            <div className="text-[10px] font-black uppercase tracking-wider text-sky-400 mb-1">
              Barcelona — {language === 'pl' ? 'źródła danych' : language === 'cs' ? 'zdroje dat' : 'data sources'}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className="w-3 h-3 rounded-full bg-violet-600 border-2 border-white shrink-0" />
              <span>{language === 'pl' ? 'Pociągi Renfe Rodalies + FGC: GPS' : language === 'cs' ? 'Vlaky Renfe Rodalies + FGC: GPS' : 'Renfe Rodalies + FGC trains: GPS'} ({vehicles.filter((v: any) => v.sourceQuality === 'gps').length})</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold mt-0.5">
              <span className="w-3 h-3 rounded-full bg-amber-500 border-2 border-dashed border-white shrink-0 opacity-70" />
              <span>{language === 'pl' ? 'Autobusy AMB: pozycja szacowana (nie GPS)' : language === 'cs' ? 'Autobusy AMB: odhadovaná poloha (ne GPS)' : 'AMB buses: estimated position (not GPS)'} ({vehicles.filter((v: any) => v.sourceQuality === 'estimated').length})</span>
            </div>
            <div className="text-[10px] font-medium text-amber-400 mt-1 leading-snug">
              {language === 'pl'
                ? 'Autobusy/metro/tramwaje TMB nie mają publicznego GPS i nie są pokazywane (potrzebny klucz TMB API).'
                : language === 'cs'
                  ? 'Autobusy/metro/tramvaje TMB nemají veřejné GPS a nezobrazují se (nutný klíč TMB API).'
                  : 'TMB buses/metro/trams have no public GPS and are not shown (TMB API key required).'}
            </div>
          </div>
        </div>
      )}

      {/* Top Banner when API Diagnostics Mode is Active */}
      {apiDiagnosticsEnabled && (
        <div className="absolute top-16 md:top-4 left-1/2 -translate-x-1/2 z-[1015] bg-slate-950/95 backdrop-blur-md border-2 border-emerald-500/80 rounded-2xl px-5 py-3 shadow-[0_15px_30px_rgba(0,0,0,0.8)] flex items-center gap-4 text-white animate-fade-in pointer-events-auto">
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            <div className="flex flex-col text-left">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Code className="h-3.5 w-3.5" />
                {language === 'pl' ? 'DIAGNOSTYKA API AKTYWNA' : 'API DIAGNOSTICS ACTIVE'}
              </span>
              <span className="text-[11px] text-slate-300 font-medium">
                {language === 'pl' 
                  ? 'Kliknij dowolny pojazd lub przystanek, aby wyświetlić surowe dane JSON z API.' 
                  : 'Click any vehicle or stop to inspect raw JSON response from system.'}
              </span>
            </div>
          </div>
          {onToggleApiDiagnostics && (
            <button
              onClick={() => onToggleApiDiagnostics(false)}
              className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 active:scale-95 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
            >
              {language === 'pl' ? 'Wyłącz' : 'Disable'}
            </button>
          )}
        </div>
      )}

      {/* Line directions top bar in arrow correction mode */}
      {arrowModeEnabled && selectedStop && (() => {
        // Build line directions map
        const stopLines = getLinesForStop(selectedStop.id, selectedStop.name);
        const lineDirectionsMap: Record<string, Set<string>> = {};
        
        (departures || []).forEach((dep: any) => {
          const lineName = dep.routeShortName;
          const dir = dep.direction;
          if (lineName && dir) {
            if (!lineDirectionsMap[lineName]) {
              lineDirectionsMap[lineName] = new Set();
            }
            lineDirectionsMap[lineName].add(dir);
          }
        });
        
        stopLines.forEach((lId: string) => {
          const line = LINES[lId];
          if (line) {
            if (!lineDirectionsMap[line.name]) {
              lineDirectionsMap[line.name] = new Set();
            }
            if (lineDirectionsMap[line.name].size === 0) {
              if (line.destination) {
                lineDirectionsMap[line.name].add(line.destination);
              }
            }
          }
        });

        return (
          <div 
            className="absolute top-16 md:top-4 left-1/2 -translate-x-1/2 z-[1010] bg-slate-950/90 backdrop-blur-md border border-sky-500/30 rounded-2xl px-5 py-3 shadow-[0_15px_30px_rgba(0,0,0,0.5)] flex flex-col items-center max-w-[90vw] gap-2 text-white animate-fade-in pointer-events-auto"
          >
            <div className="text-[10px] uppercase tracking-wider text-sky-400 font-extrabold flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 animate-spin-slow text-sky-400" />
              <span>{language === 'pl' ? 'Kierunki linii dla' : 'Line directions for'}:</span>
              <span className="text-white font-black">
                {selectedStop.name}{selectedStop.stopCode ? ` ${selectedStop.stopCode}` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 max-h-[100px] overflow-y-auto custom-scrollbar">
              {Object.entries(lineDirectionsMap).map(([lineName, dirsSet], idx) => {
                const lineObj = Object.values(LINES).find(l => l.name === lineName);
                const lineColor = lineObj?.color || '#6366f1';
                const dirs = Array.from(dirsSet);
                return (
                  <div key={`ldir-${lineName}-${idx}`} className="flex items-center gap-2 bg-slate-900/80 border border-slate-800/80 rounded-xl px-2.5 py-1 text-xs">
                    <span 
                      className="text-white font-extrabold px-1.5 py-0.5 rounded-lg text-[10px] font-mono shadow-sm shrink-0"
                      style={{ backgroundColor: lineColor }}
                    >
                      {lineName}
                    </span>
                    <div className="flex flex-col text-left">
                      {dirs.map((d: string, dIdx: number) => (
                        <span 
                          key={dIdx} 
                          className="text-[10px] font-semibold text-slate-300 truncate max-w-[140px] text-left"
                        >
                          → {d}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Mobile Safe Area Glass Backdrop */}
      <div 
        className="absolute top-0 left-0 right-0 z-[1005] md:hidden pointer-events-none backdrop-blur-md border-b flex items-center justify-center overflow-hidden"
        style={{ 
          height: 'max(env(safe-area-inset-top, 0px), 26px)',
          backgroundColor: isLightUi ? 'rgba(255, 255, 255, 0.95)' : isMidnightUi ? 'rgba(0, 0, 0, 0.95)' : isGrayUi ? 'rgba(72, 80, 88, 0.95)' : 'rgba(15, 23, 42, 0.95)',
          borderColor: isLightUi ? 'rgba(226, 232, 240, 0.5)' : isMidnightUi ? 'rgba(24, 24, 27, 0.5)' : isGrayUi ? 'rgba(95, 103, 112, 0.5)' : 'rgba(30, 41, 59, 0.5)'
        }}
      >
        <div className="flex items-center justify-center gap-1.5 pointer-events-auto select-none py-1">
          <Bus className="w-3.5 h-3.5 text-amber-500 animate-spin shrink-0" style={{ animationDuration: '3s' }} />
          <span className={`text-[11px] font-black tracking-widest lowercase font-mono ${isLightUi ? 'text-slate-900' : 'text-slate-100'}`}>
            albatrosova
          </span>
        </div>
      </div>

      {/* Floating HUD Container - Left Side */}
      <div 
        className="absolute left-4 z-[1000] flex items-center gap-2 pointer-events-none"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 16px)' }}
      >
        {/* Hamburger button */}
        <button
          onClick={() => onToggleSidebar(!sidebarOpen)}
          className={`h-8 w-8 flex items-center justify-center rounded-lg shadow-xl transition-all cursor-pointer pointer-events-auto ${hudBtnClass}`}
          id="map_hamburger_menu"
          title="Menu główne"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Search button */}
        <button
          onClick={() => {
            setIsSearchModalOpen(true);
            setFavsOpen(false);
            setLegendOpen(false);
            // Programmatically focus synchronously to bring up the keyboard on mobile
            if (modalSearchInputRef.current) {
              modalSearchInputRef.current.focus();
            }
            setTimeout(() => {
              if (modalSearchInputRef.current) {
                modalSearchInputRef.current.focus();
                modalSearchInputRef.current.select();
              }
            }, 30);
          }}
          className={`h-8 w-8 flex items-center justify-center rounded-lg shadow-xl transition-all cursor-pointer pointer-events-auto ${hudBtnClass} ${
            isSearchModalOpen ? (isLightUi ? 'ring-2 ring-slate-500' : 'ring-2 ring-indigo-500') : ''
          }`}
          id="map_search_button"
          title={language === 'pl' ? 'Wyszukaj pojazd, przystanek lub linię' : 'Search vehicles, stops or lines'}
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Filter Button */}
        <button
          onClick={() => {
            setIsFilterPanelOpen(!isFilterPanelOpen);
            setFavsOpen(false);
            setLegendOpen(false);
          }}
          className={`h-8 w-8 flex items-center justify-center rounded-lg shadow-xl transition-all cursor-pointer pointer-events-auto ${hudBtnClass} ${
            isFilterPanelOpen ? (isLightUi ? 'ring-2 ring-slate-500' : 'ring-2 ring-indigo-500') : ''
          }`}
          id="map_filters_button"
          title={language === 'pl' ? 'Panel Filtrowania' : 'Filter panel'}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </div>

      {/* Floating Filter Panel Overlay */}
      {isFilterPanelOpen && (
        <div 
          className={`absolute left-4 w-80 z-[1010] backdrop-blur-md rounded-2xl p-4 flex flex-col gap-3.5 pointer-events-auto select-none animate-fade-in ${panelBgClass}`}
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 56px)' }}
        >
          <div className={`flex items-center justify-between border-b pb-2 ${panelDividerClass}`}>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className={`h-4 w-4 ${isLightUi ? 'text-slate-600' : 'text-indigo-400'}`} />
              <span className={`font-extrabold text-xs tracking-wider ${panelHeadingClass}`}>
                {language === 'pl' ? 'PANEL FILTROWANIA' : 'FILTER PANEL'}
              </span>
            </div>
            <button 
              onClick={() => setIsFilterPanelOpen(false)}
              className="text-slate-400 hover:text-red-400 transition-colors p-1 rounded-lg hover:bg-slate-800/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Custom Tracked Lines Tag Chip Input */}
          <div className="flex flex-col gap-1.5">
            <label className={`text-[10px] font-bold uppercase tracking-wider ${panelSubTextClass}`}>
              {language === 'pl' ? 'Śledź konkretne linie (Enter)' : 'Track specific lines (Enter)'}
            </label>
            <div className="flex flex-col gap-2">
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder={language === 'pl' ? 'Wpisz np. 6, 115, 12, kliknij Enter...' : 'Enter e.g. 6, 115, 12, click Enter...'}
                  value={chipInput}
                  onChange={(e) => setChipInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const val = chipInput.trim();
                      if (val) {
                        if (!lineChips.includes(val)) {
                          setLineChips([...lineChips, val]);
                        }
                        setChipInput('');
                      }
                    }
                  }}
                  className={`w-full text-xs rounded-lg pl-3 pr-8 py-2 focus:outline-none ${panelInputClass}`}
                />
                {chipInput && (
                  <button onClick={() => setChipInput('')} className="absolute right-2.5 text-slate-450 hover:text-red-400 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Tag Chips rendering */}
              {lineChips.length > 0 && (
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto custom-scrollbar p-1">
                  {lineChips.map((chip, idx) => {
                    // Find actual line details in LINES
                    const matchedLine = Object.values(LINES).find(l => 
                      l.name.toLowerCase() === chip.toLowerCase() || 
                      Object.keys(LINES).some(k => k.toLowerCase() === chip.toLowerCase() && LINES[k].name === l.name)
                    );
                    const lineColor = matchedLine?.color || '#6366f1';
                    const lineType = matchedLine?.type || 'bus';
                    const iconElement = lineType === 'tram' ? (
                      <svg className="w-3.5 h-3.5 text-white shrink-0" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                      </svg>
                    ) : (
                      <i className="fa-solid fa-bus-simple text-[11px] text-white shrink-0"></i>
                    );

                    return (
                      <div
                        key={`chip-${chip}-${idx}`}
                        style={{
                          backgroundColor: `${lineColor}33`,
                          borderColor: lineColor,
                          boxShadow: `0 0 10px ${lineColor}60`,
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-extrabold rounded-full transition-all duration-300 animate-pulse text-white hover:scale-105 select-none"
                      >
                        <span className="flex items-center justify-center shrink-0">{iconElement}</span>
                        <span>{chip}</span>
                        <button
                          type="button"
                          onClick={() => setLineChips(lineChips.filter(c => c !== chip))}
                          className="hover:text-red-400 text-slate-300 ml-1 transition-colors cursor-pointer flex items-center justify-center"
                        >
                          <X className="h-2.5 w-2.5 stroke-[3]" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* All types (specific model from database) */}
          <div className="flex flex-col gap-1.5">
            <label className={`text-[10px] font-bold uppercase tracking-wider ${panelSubTextClass}`}>
              {language === 'pl' ? 'Wszystkie typy (model)' : 'All types (model)'}
            </label>
            <div className="relative">
              <select
                value={filterVehicleModel}
                onChange={(e) => setFilterVehicleModel(e.target.value)}
                className={`w-full text-xs rounded-lg px-2.5 py-2 focus:outline-none appearance-none cursor-pointer ${panelInputClass}`}
                style={{ backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'></polyline></svg>")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1rem', backgroundRepeat: 'no-repeat' }}
              >
                <option value="all" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Wszystkie typy' : 'All types'}</option>
                {availableModels.map((model: string) => (
                  <option key={model} value={model} className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{model}</option>
                ))}
              </select>
            </div>
          </div>

          {/* All vehicles (Bus, Tram) */}
          <div className="flex flex-col gap-1.5">
            <label className={`text-[10px] font-bold uppercase tracking-wider ${panelSubTextClass}`}>
              {language === 'pl' ? 'Wszystkie pojazdy' : 'All vehicles'}
            </label>
            <div className="relative">
              <select
                value={filterVehicleType}
                onChange={(e) => setFilterVehicleType(e.target.value as any)}
                className={`w-full text-xs rounded-lg px-2.5 py-2 focus:outline-none appearance-none cursor-pointer ${panelInputClass}`}
                style={{ backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'></polyline></svg>")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1rem', backgroundRepeat: 'no-repeat' }}
              >
                <option value="all" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Wszystkie pojazdy' : 'All vehicles'}</option>
                <option value="bus" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Autobus' : 'Bus'}</option>
                <option value="tram" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Tramwaj' : 'Tram'}</option>
              </select>
            </div>
          </div>

          {/* Status state filtering */}
          <div className="flex flex-col gap-1.5">
            <label className={`text-[10px] font-bold uppercase tracking-wider ${panelSubTextClass}`}>
              {language === 'pl' ? 'Stan pojazdu' : 'Vehicle status'}
            </label>
            <div className="relative">
              <select
                value={filterStatusState}
                onChange={(e) => setFilterStatusState(e.target.value as any)}
                className={`w-full text-xs rounded-lg px-2.5 py-2 focus:outline-none appearance-none cursor-pointer ${panelInputClass}`}
                style={{ backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'></polyline></svg>")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1rem', backgroundRepeat: 'no-repeat' }}
              >
                <option value="all" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Wszystkie stany' : 'All states'}</option>
                <option value="przed_czasem" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Przed czasem' : 'Before time'}</option>
                <option value="punktualny" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Planowo' : 'Punctual'}</option>
                <option value="opozniony" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Opóźniony' : 'Delayed'}</option>
                <option value="przerwa" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Przerwa' : 'Break'}</option>
                <option value="brak_linii" className={isLightUi ? 'text-slate-800' : 'text-zinc-100 bg-[#121212]'}>{language === 'pl' ? 'Brak linii (Przejazd techniczny)' : 'No line (Technical run)'}</option>
              </select>
            </div>
          </div>

          {/* Reset Filters button */}
          <button
            onClick={() => {
              setFilterSearchQuery('');
              setFilterVehicleModel('all');
              setFilterVehicleType('all');
              setFilterStatusState('all');
              setLineChips([]);
              setChipInput('');
            }}
            className={`w-full mt-1 active:scale-98 text-xs font-bold py-2.5 px-4 rounded-xl transition-all cursor-pointer border ${
              isLightUi 
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-transparent shadow-sm' 
                : 'bg-[#252f3d] hover:bg-[#2d3a4b] text-slate-200 border-slate-700/50'
            }`}
          >
            {language === 'pl' ? 'Resetuj filtry' : 'Reset filters'}
          </button>
        </div>
      )}

      {/* Floating HUD - Right Side (Zoom controls first, then Favorites) */}
      <div 
        className={`absolute right-4 ${favsOpen ? 'z-[1200]' : 'z-[1000]'} flex flex-col gap-2 items-end pointer-events-none`}
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 16px)' }}
      >
        {/* Custom Map Zoom Controls */}
        <div className={`flex flex-col rounded-lg shadow-xl overflow-hidden pointer-events-auto shrink-0 w-8 border ${
          isLightUi 
            ? 'bg-white border-slate-200' 
            : isMidnightUi 
              ? 'bg-zinc-950 border-zinc-900 shadow-xl' 
              : isGrayUi 
                ? 'bg-[#485058] border-slate-650' 
                : 'bg-[#464e56] border-slate-700/30'
        }`}>
          <button
            onClick={() => {
              if (mapRef.current) {
                mapRef.current.zoomIn();
              }
            }}
            className={`h-8 w-8 flex items-center justify-center font-extrabold transition-all cursor-pointer text-base select-none border-b ${
              isLightUi 
                ? 'text-slate-800 hover:bg-slate-50 border-slate-200' 
                : isMidnightUi 
                  ? 'text-zinc-100 hover:bg-zinc-900 border-zinc-900' 
                  : isGrayUi 
                    ? 'text-white hover:bg-white/5 border-slate-650' 
                    : 'text-white hover:bg-[#3e545c] border-slate-700/30'
            }`}
            title="Przybliż"
          >
            +
          </button>
          <button
            onClick={() => {
              if (mapRef.current) {
                mapRef.current.zoomOut();
              }
            }}
            className={`h-8 w-8 flex items-center justify-center font-extrabold transition-all cursor-pointer text-base select-none ${
              isLightUi 
                ? 'text-slate-800 hover:bg-slate-50' 
                : isMidnightUi 
                  ? 'text-zinc-100 hover:bg-zinc-900' 
                  : isGrayUi 
                    ? 'text-white hover:bg-white/5' 
                    : 'text-white hover:bg-[#3e545c]'
            }`}
            title="Oddal"
          >
            −
          </button>
        </div>

        {/* Favorite Star Button */}
        <div className="relative pointer-events-auto">
          <button
            onClick={() => {
              setFavsOpen(!favsOpen);
              setSearchOpen(false);
              setHistoricOpen(false);
            }}
            className={`h-8 w-8 rounded-lg shadow-xl border flex items-center justify-center transition-all cursor-pointer ${hudBtnClass} ${
              favsOpen ? 'ring-2 ring-indigo-500' : ''
            }`}
            id="favorites_floating_toggle"
            title={language === 'en' ? 'Favorite stops' : 'Ulubione przystanki'}
          >
            <Star className={`h-4 w-4 ${favsOpen ? 'fill-current text-amber-300' : ''}`} />
          </button>

          {/* Favorites Dropdown Overlay */}
          <AnimatePresence>
            {favsOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, x: 40, y: -20 }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, x: 40, y: -20 }}
                transition={{ type: 'spring', damping: 26, stiffness: 220 }}
                className={`absolute top-11 right-0 w-[calc(100vw-32px)] md:w-96 max-h-[75vh] md:max-h-[500px] backdrop-blur-md rounded-2xl p-4 flex flex-col gap-3.5 z-[1050] overflow-hidden ${panelBgClass}`}
              >
              {/* Drag Handle on Mobile */}
              <div className={`w-12 h-1 rounded-full mx-auto md:hidden pointer-events-none ${isLightUi ? 'bg-slate-200' : 'bg-slate-800'}`} />
              
              <div className={`flex items-center justify-between border-b pb-2 ${panelDividerClass}`}>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setFavsOpen(false);
                      setShowFavoritesDashboard(true);
                    }}
                    className="text-xs font-black text-yellow-400 uppercase tracking-wider flex items-center gap-1.5 cursor-pointer hover:text-yellow-300 select-none"
                  >
                    <Star className="h-4 w-4 fill-current text-yellow-400" />
                    <span>{language === 'en' ? 'Favorites' : language === 'cs' ? 'Oblíbené' : 'Ulubione'}</span>
                  </button>
                  {/* Linking Arrow button to open Full Screen Dashboard */}
                  <button
                    onClick={() => {
                      setFavsOpen(false);
                      setShowFavoritesDashboard(true);
                    }}
                    className="p-1 rounded-lg transition-all cursor-pointer text-yellow-400 hover:text-yellow-300 hover:bg-yellow-500/10"
                    title="Otwórz panel na pełny ekran"
                  >
                    <ArrowUpRight className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
                <button
                  onClick={() => setFavsOpen(false)}
                  className={`p-1 rounded-lg transition-colors cursor-pointer ${
                    isLightUi ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="Zamknij"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {favorites.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 px-2 text-center">
                  <div className={`h-14 w-14 border rounded-2xl flex items-center justify-center text-amber-400 shadow-xl mb-3 ${
                    isLightUi ? 'bg-slate-50 border-slate-150' : 'bg-zinc-950 border-zinc-900'
                  }`}>
                    <Star className="h-7 w-7 fill-current" />
                  </div>
                  <h3 className={`text-xs font-bold tracking-wide ${panelHeadingClass}`}>Nie masz ulubionych przystanków</h3>
                  <p className={`text-[11px] mt-1 max-w-xs leading-relaxed ${panelSubTextClass}`}>
                    Aby dodać stop, kliknij gwiazdkę <span className="text-amber-400 font-bold">★</span> na stopie.
                  </p>
                </div>
              ) : (
                <div className={`flex-1 overflow-y-auto text-left scrollbar-thin pr-0.5 divide-y ${
                  isLightUi ? 'divide-slate-100' : 'divide-slate-800/40'
                }`}>
                  {Array.from(new Set(favorites)).map((stopId, fIdx) => {
                    const stop = stopsList[stopId];
                    if (!stop) return null;

                    const userLatLng = userLocation || [54.3721, 18.6019];
                    const dist = calculateDistance(userLatLng[0], userLatLng[1], stop.lat, stop.lng);
                    const distanceText = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1)} km`;
                    const stopLines = getLinesForStop(stop.id, stop.name);
                    const trackedLineIds = selectedLinesForStop[stopId] || stopLines;

                    // Next departure (deterministic countdown logic)
                    const currentMinutes = getLocalTime().getMinutes();

                    return (
                      <div key={`fav-stop-${stopId}-${fIdx}`} className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-2">
                        {/* Stop Header Row */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <button
                              onClick={() => {
                                setFollowing(false);
                                onSelectStop(stop);
                                if (mapRef.current) {
                                  const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, panelHeight / 2);
                                  safeFlyTo(offsetCoords, mapRef.current.getZoom());
                                }
                              }}
                              className={`text-left text-xs font-black transition-colors truncate flex items-center gap-1.5 w-full cursor-pointer ${
                                isLightUi ? 'text-slate-900 hover:text-indigo-600' : 'text-slate-100 hover:text-indigo-400'
                              }`}
                            >
                              {isStopOnDemand(stop, selectedVehicle?.lineId || selectedCourse?.routeId || selectedLineId, stops) && <PulsingHandIcon className="w-4 h-4" />}
                              <span className="truncate">{stop.name}{shouldDisplayStopCode(stop.stopCode) ? ` ${stop.stopCode}` : ''}</span>
                            </button>
                            <span className={`text-[10px] font-medium flex items-center gap-1 mt-0.5 ${isLightUi ? 'text-slate-600' : 'text-slate-400'}`}>
                              <Navigation className="h-3 w-3 text-indigo-500 rotate-45 shrink-0" />
                              <span>{distanceText} od Ciebie</span>
                              {!userLocation && <span className={isLightUi ? 'text-slate-500 text-[9px]' : 'text-slate-600 text-[9px]'}>(szacowane)</span>}
                            </span>
                          </div>

                          <button
                            onClick={() => toggleFavorite(stopId)}
                            className={`p-1 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                              isLightUi 
                                ? 'bg-slate-100 border-slate-200 text-amber-500 hover:text-rose-600 hover:bg-slate-200' 
                                : 'bg-slate-950 border-slate-800 text-amber-400 hover:text-rose-500 hover:border-slate-800'
                            }`}
                            title="Usuń z ulubionych"
                          >
                            <Star className="h-3.5 w-3.5 fill-current" />
                          </button>
                        </div>

                        {/* Stop's Lines Badge Rail */}
                        {stopLines.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {stopLines.map((lineId, idx) => {
                              const lineObj = LINES[lineId];
                              const isSelected = trackedLineIds.includes(lineId);
                              return (
                                <button
                                  key={`${lineId}-${idx}`}
                                  onClick={() => {
                                    setSelectedLinesForStop(prev => {
                                      const isAlreadyFilterDefined = !!prev[stopId];
                                      const current = prev[stopId] || [];
                                      let next: string[];
                                      if (!isAlreadyFilterDefined) {
                                        next = [lineId];
                                      } else {
                                        if (current.includes(lineId)) {
                                          next = current.filter(id => id !== lineId);
                                          if (next.length === 0) {
                                            const { [stopId]: _, ...rest } = prev;
                                            return rest;
                                          }
                                        } else {
                                          next = [...current, lineId];
                                        }
                                      }
                                      return { ...prev, [stopId]: next };
                                    });
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-extrabold rounded transition-all duration-200 cursor-pointer ${
                                    isSelected
                                      ? 'text-white shadow-sm font-black'
                                      : isLightUi
                                        ? 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
                                        : 'text-slate-400 hover:text-slate-200 bg-slate-950/60'
                                  }`}
                                  style={{
                                    backgroundColor: isSelected ? lineObj?.color : undefined,
                                    border: `1px solid ${
                                      isSelected 
                                        ? lineObj?.color 
                                        : isLightUi 
                                          ? 'rgba(203, 213, 225, 0.8)' 
                                          : 'rgba(51, 65, 85, 0.4)'
                                    }`
                                  }}
                                >
                                  {lineObj?.name || lineId}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Multi-Line Departures & Live GPS Info */}
                        <div className="flex flex-col gap-1.5 mt-1">
                          {trackedLineIds.map((lineId, idx) => {
                            const lineObj = LINES[lineId];
                            if (!lineObj) return null;

                            const lineIdx = stopLines.indexOf(lineId);
                            const baseTime = ((currentMinutes + (lineIdx >= 0 ? lineIdx : 0) * 7) % 15) + 2;

                            const stopDeps = getDeparturesForStopId(stopId);
                            const lineDeps = stopDeps.filter((d: any) => compareLineId(d.routeShortName || d.routeId, lineId));
                            let departureText = '';
                            let bestDep = null;
                            
                            if (lineDeps.length > 0) {
                              let bestDiffMs = Infinity;
                              const now = getLocalTime();
                              const processedDeps = lineDeps.map((d: any) => {
                                const depTime = parseLocalDate(d.estimatedTime || d.theoreticalTime);
                                return {
                                  ...d,
                                  parsedDepTime: depTime,
                                  diffMs: depTime.getTime() - now.getTime()
                                };
                              });

                              processedDeps.sort((a, b) => a.parsedDepTime.getTime() - b.parsedDepTime.getTime());
                              const found = processedDeps.find(d => d.diffMs >= -40000);

                              if (found) {
                                bestDep = found;
                                bestDiffMs = found.diffMs;
                                const diffMin = Math.round(bestDiffMs / 60000);
                                const depTime = found.parsedDepTime;
                                const hrs = String(depTime.getHours()).padStart(2, '0');
                                const mins = String(depTime.getMinutes()).padStart(2, '0');
                                const timeStr = `${hrs}:${mins}`;
                                
                                if (diffMin <= 0) {
                                  departureText = language === 'pl' ? 'teraz' : (language === 'cs' ? 'teď' : 'now');
                                } else if (diffMin <= 59) {
                                  departureText = language === 'pl' 
                                    ? `za ${diffMin} min` 
                                    : language === 'cs' 
                                      ? `za ${diffMin} min` 
                                      : `in ${diffMin} min`;
                                } else {
                                  departureText = language === 'pl' 
                                    ? `odjazd o ${timeStr}` 
                                    : language === 'cs' 
                                      ? `odjezd v ${timeStr}` 
                                      : `departure at ${timeStr}`;
                                }
                              }
                            }
                            
                            let bestOfflineDep = null;
                            const currentOfflineDeps = favoritesOfflineDepsMap[stopId] || (selectedStop && stopId === selectedStop.id ? selectedStopOfflineDeps : []);
                            if (!departureText && currentOfflineDeps && currentOfflineDeps.length > 0) {
                              const lineOfflineDeps = currentOfflineDeps.filter((d: any) => compareLineId(d.routeShortName || d.routeId, lineId));
                              if (lineOfflineDeps.length > 0) {
                                const now = getLocalTime();
                                const processedOffline = lineOfflineDeps.map((d: any) => {
                                  const depTime = parseLocalDate(d.departureTime);
                                  return {
                                    ...d,
                                    parsedDepTime: depTime,
                                    diffMs: depTime.getTime() - now.getTime()
                                  };
                                });

                                processedOffline.sort((a, b) => a.parsedDepTime.getTime() - b.parsedDepTime.getTime());
                                const foundOffline = processedOffline.find(d => d.diffMs >= -40000);

                                if (foundOffline) {
                                  bestOfflineDep = foundOffline;
                                  const bestOfflineDiffMs = foundOffline.diffMs;
                                  const diffMin = Math.round(bestOfflineDiffMs / 60000);
                                  const timeStr = foundOffline.departureTime;
                                  
                                  if (diffMin <= 59) {
                                    departureText = language === 'pl' 
                                      ? `za ${diffMin} min` 
                                      : language === 'cs' 
                                        ? `za ${diffMin} min` 
                                        : `in ${diffMin} min`;
                                  } else {
                                    departureText = language === 'pl' 
                                      ? `odjazd o ${timeStr}` 
                                      : language === 'cs' 
                                        ? `odjezd v ${timeStr}` 
                                        : `departure at ${timeStr}`;
                                  }
                                }
                              }
                            }
                            
                            const upcomingDep = bestDep || bestOfflineDep;
                            let isSoon = false;
                            if (upcomingDep) {
                              const now = getLocalTime();
                              const depTimeStr = upcomingDep.estimatedTime || upcomingDep.theoreticalTime || upcomingDep.departureTime;
                              const depTime = parseLocalDate(depTimeStr);
                              const diffMs = depTime.getTime() - now.getTime();
                              const diffMin = diffMs / 60000;
                              if (diffMin >= -5 && diffMin <= 90) {
                                isSoon = true;
                              }
                            }

                            let activeVehicle = null;
                            if (upcomingDep && isSoon) {
                              const normUpcomingBrigade = upcomingDep.brigade ? String(upcomingDep.brigade).trim().toLowerCase().replace(/^0+/, '') : '';
                              activeVehicle = vehicles.find(v => {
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
                            }
                            
                            if (!departureText) {
                              departureText = language === 'pl' 
                                ? 'nie kursuje' 
                                : language === 'cs' 
                                  ? 'nejede' 
                                  : 'not operating';
                            }

                            return (
                              <div key={`${lineId}-${idx}`} className={`p-2.5 border rounded-xl flex flex-col gap-1.5 shadow-inner ${
                                isLightUi 
                                  ? 'bg-slate-50 border-slate-200 text-slate-950' 
                                  : 'bg-slate-950/60 border-slate-800/40 text-white'
                              }`}>
                                <div className="flex items-center justify-between text-[11px] font-semibold">
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: lineObj.color }} />
                                    <span className={`font-black ${isLightUi ? 'text-slate-950' : 'text-zinc-100'}`}>{lineObj.name}</span>
                                  </div>
                                  <span className={`font-black font-mono ${isLightUi ? 'text-amber-600' : 'text-amber-400'}`}>
                                    {departureText}
                                  </span>
                                </div>

                                <div className={`border-t pt-1.5 flex items-center justify-between text-[10px] ${
                                  isLightUi ? 'border-slate-200' : 'border-slate-800/40'
                                }`}>
                                  {activeVehicle ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setTrackedVehicleFromStopPanel(activeVehicle);
                                        setFollowing(true);
                                        onSelectVehicleId?.(activeVehicle.id);
                                        if (mapRef.current) {
                                          const offsetCoords = getOffsetLatLng(activeVehicle.lat, activeVehicle.lng, 120);
                                          safeFlyTo(offsetCoords, 16);
                                        }
                                      }}
                                      className="w-full flex items-center justify-between text-left hover:bg-emerald-500/15 p-1 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-emerald-500/20"
                                      title={language === 'pl' ? 'Pokaż i śledź pojazd na mapie' : 'Show and follow vehicle on map'}
                                    >
                                      <div className="flex flex-col min-w-0 pr-1 text-left">
                                        <span className={`font-black truncate leading-tight ${
                                          isLightUi ? 'text-slate-800' : 'text-slate-200'
                                        }`}>
                                          {activeVehicle.model}
                                        </span>
                                        <span className={`text-[9px] font-bold font-mono ${isLightUi ? 'text-slate-600' : 'text-slate-400'}`}>
                                          #{activeVehicle.sideNumber} • {activeVehicle.speed} km/h
                                        </span>
                                      </div>
                                      <span className="text-[9px] font-extrabold px-1.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 rounded text-emerald-600 dark:text-emerald-400 shrink-0 select-none font-mono flex items-center gap-1.5 hover:bg-emerald-500/20 transition-colors">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                        <span>GPS AKTYWNY</span>
                                      </span>
                                    </button>
                                  ) : (
                                    <>
                                      <div className="flex flex-col text-left">
                                        <span className={`font-bold leading-tight ${
                                          isLightUi ? 'text-slate-700' : 'text-slate-400'
                                        }`}>
                                          Rozkładowy kurs
                                        </span>
                                      </div>
                                      <span className={`text-[9px] font-medium ${isLightUi ? 'text-slate-600' : 'text-slate-500'} italic`}>Brak GPS</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Floating Selected Stop Information Panel (Centered stunning 1:1 departures board matching user picture) */}
      {selectedStop && !arrowModeEnabled && (() => {
        const selectedStopLines = getLinesForStop(selectedStop.id, selectedStop.name).map(lId => LINES[lId]).filter(Boolean);
        const stopHasTram = selectedStop.type === 'TRAM' || selectedStop.type === 'tram' || selectedStopLines.some(l => l.type === 'tram');

        const departuresList = realDepartures || [];
        const departureTypes = departuresList.map(dep => {
          const lineName = dep.routeShortName;
          const num = parseInt(lineName, 10);
          if (!isNaN(num)) {
            return num <= 13 ? 'tram' : 'bus';
          }
          if (lineName.toUpperCase().startsWith('S')) return 'train';
          return 'bus';
        });

        const hasTram = selectedStopLines.some(l => l.type === 'tram') || selectedStop.type === 'TRAM' || selectedStop.type === 'tram' || departureTypes.includes('tram');
        const hasBus = selectedStopLines.some(l => l.type === 'bus') || selectedStop.type === 'BUS' || selectedStop.type === 'bus' || departureTypes.includes('bus');
        const hasTrain = selectedStopLines.some(l => l.type === 'train') || selectedStop.type === 'train' || departureTypes.includes('train');

        const { isTramType, isBusType, isTrainType } = getStopTransportTypes(selectedStop, customStops);

        const tramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_tram_color=([^;]+)/) : null;
        const defaultTramColor = '#F7941F';
        const activeTramColor = customTramColor || (tramMatch ? decodeURIComponent(tramMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_tram_color')) || defaultTramColor);

        const busMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_bus_color=([^;]+)/) : null;
        const defaultBusColor = '#bd202e';
        const activeBusColor = customBusColor || (busMatch ? decodeURIComponent(busMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_bus_color')) || defaultBusColor);

        const nightMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_night_color=([^;]+)/) : null;
        const activeNightColor = customNightColor || (nightMatch ? decodeURIComponent(nightMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_night_color')) || '#000000');

        const allStopLineNames = new Set<string>();
        selectedStopLines.forEach(l => { if (l && l.name) allStopLineNames.add(String(l.name)); });

        (departures || realDepartures || []).forEach((dep: any) => {
          const lineName = dep.routeShortName || dep.routeId;
          if (lineName) allStopLineNames.add(String(lineName));
        });

        if (stopDataCacheRef.current[selectedStop.id]) {
          const cached = stopDataCacheRef.current[selectedStop.id];
          (cached.realDepartures || []).forEach((dep: any) => {
            const lineName = dep.routeShortName || dep.routeId;
            if (lineName) allStopLineNames.add(String(lineName));
          });
          (cached.stopTimetable || []).forEach((dep: any) => {
            const lineName = dep.routeShortName || dep.routeId;
            if (lineName) allStopLineNames.add(String(lineName));
          });
        }

        const lineNamesList = Array.from(allStopLineNames);
        const hasNight = lineNamesList.some(name => isNightLine(name));
        const hasRegular = lineNamesList.some(name => !isNightLine(name));

        const isNightStopOnly = hasNight && !hasRegular;

        const selectedStopCustomColor = (selectedStop as any).color || (customStops && customStops[selectedStop.id]?.color);

        let stopPanelDynamicColor = activeBusColor;
        let stopShadowStyle = `0 -4px 30px ${activeBusColor}55`;
        if (selectedStopCustomColor) {
          stopPanelDynamicColor = selectedStopCustomColor;
          stopShadowStyle = `0 -4px 30px ${selectedStopCustomColor}55`;
        } else if (isTrainType) {
          stopPanelDynamicColor = '#10b981';
          stopShadowStyle = '0 -4px 30px rgba(16,185,129,0.35)';
        } else if (isNightStopOnly) {
          stopPanelDynamicColor = activeNightColor;
          stopShadowStyle = `0 -4px 30px ${activeNightColor}77`;
        } else if (isTramType && isBusType) {
          stopPanelDynamicColor = activeTramColor;
          stopShadowStyle = `0 -4px 30px ${activeTramColor}55`;
        } else if (isTramType) {
          stopPanelDynamicColor = activeTramColor;
          stopShadowStyle = `0 -4px 30px ${activeTramColor}55`;
        } else if (isBusType) {
          stopPanelDynamicColor = activeBusColor;
          stopShadowStyle = `0 -4px 30px ${activeBusColor}55`;
        }

        const stopBgClass = isLightUi
          ? 'bg-white'
          : isMidnightUi
            ? 'bg-black'
            : isGrayUi
              ? 'bg-[#485058]'
              : 'bg-zinc-900/98'; // high opacity background to decrease transparency

        const handleDeparturesScroll = (e: React.UIEvent<HTMLDivElement>) => {
          // No-op (removed scrolling focusing/redirecting to vehicle panel)
        };

        const stopLines = getLinesForStop(selectedStop.id, selectedStop.name);
        const isTramStop = stopLines.some(lineId => {
          const lineObj = LINES[lineId];
          return lineObj ? lineObj.type === 'tram' : false;
        });
        const isBusStop = stopLines.some(lineId => {
          const lineObj = LINES[lineId];
          return lineObj ? lineObj.type === 'bus' : false;
        });

        const isTrainStop = (isTrainType || selectedStop.type === 'train') && !isTramType && !isBusType && selectedStop.type !== 'tram' && selectedStop.type !== 'bus';

        return (
          <div 
            className="absolute bottom-0 left-0 w-full md:left-1/2 md:-translate-x-1/2 md:w-[calc(100%-32px)] md:max-w-[600px] md:bottom-0 z-[1001] px-0 flex flex-col gap-0 pointer-events-none select-none transition-all duration-300"
            style={{ 
              fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
              filter: `drop-shadow(0 -8px 16px rgba(0,0,0,0.4)) drop-shadow(0 -4px 6px rgba(0,0,0,0.2))`
            }}
          >
            <div 
              className={`pointer-events-auto w-full backdrop-blur-md border-2 ${stopBgClass} md:rounded-t-[24px] overflow-hidden pb-0 flex flex-col gap-0 animate-fade-in relative`}
              style={{ boxShadow: stopShadowStyle, borderColor: stopPanelDynamicColor }}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
            >
              {/* Header section (strictly matching vehicle panel!) */}
              <div 
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{ touchAction: 'none' }}
                className={`w-full h-[59px] md:rounded-t-[22px] rounded-b-none border-b flex items-center justify-between px-4 pointer-events-auto relative pt-2 shrink-0 cursor-grab active:cursor-grabbing touch-none ${
                  isDraggingState ? 'transition-none' : 'transition-all duration-300'
                } ${
                  isLightUi 
                    ? 'bg-white border-slate-200 border-b-slate-100 text-slate-800' 
                    : isMidnightUi
                      ? 'bg-black border-zinc-900 border-b-zinc-900 text-zinc-100'
                      : isGrayUi
                        ? 'bg-[#485058] border-slate-650 border-b-slate-600 text-white'
                        : 'bg-zinc-900/98 border-zinc-800/80 border-b-zinc-850 text-white'
                }`}
              >
                {/* Grab handle inside the header */}
                <div 
                  className="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full pointer-events-none opacity-40 z-10 bg-slate-400"
                />
                
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {/* Circular badge logo with white tram/bus icon or train emoji in selected custom color */}
                  <div 
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-md transition-all duration-200 border border-white/20 z-10"
                    style={{ 
                      background: selectedStopCustomColor
                        ? selectedStopCustomColor
                        : (isTrainType
                            ? '#10b981'
                            : (isNightStopOnly 
                                ? activeNightColor 
                                : (isTramStop && isBusStop 
                                    ? `linear-gradient(135deg, ${activeTramColor} 50%, ${activeBusColor} 50%)` 
                                    : (isTramStop ? activeTramColor : activeBusColor))))
                    }}
                  >
                    {isTrainType ? (
                      <svg className="h-5.5 w-5.5 text-white drop-shadow-sm" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                        <path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" />
                      </svg>
                    ) : isTramStop ? (
                      <svg className="h-5.5 w-5.5 text-white drop-shadow-sm" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                        <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                      </svg>
                    ) : (
                      <i className="fa-solid fa-bus text-lg text-white drop-shadow-sm"></i>
                    )}
                  </div>
                  
                  {/* Stop Name (matching photo!) */}
                  <AutoMarqueeText
                    text={selectedStop.name}
                    icon={isStopOnDemand(selectedStop, selectedVehicle?.lineId || selectedCourse?.routeId || selectedLineId, stops) ? <PulsingHandIcon className="w-4.5 h-4.5 shrink-0" /> : undefined}
                    className={`text-[15px] md:text-[16px] font-bold tracking-tight ml-0.5 text-left ${
                      isLightUi ? 'text-slate-900' : 'text-slate-100'
                    }`}
                  />
                </div>

                {/* Stop ID & Zone badges */}
                <div className="px-4 pb-2 flex gap-2 items-center flex-wrap">
                  <span className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded border transition-colors ${
                    isLightUi 
                      ? 'bg-slate-200/60 text-slate-500 border-slate-300/50' 
                      : 'bg-zinc-800/80 text-zinc-400 border-zinc-700/50'
                  }`}>
                    idd:{String(selectedStop.id || '').replace(/^(gtfs_|stop_)/i, '')}
                  </span>
                  {selectedStop.zone && !(selectedStop.cityName === 'Praha' || (selectedStop as any).companyCode === 'PID' || String(selectedStop.id).toLowerCase().startsWith('u') || String(selectedStop.id).toLowerCase().startsWith('praha_') || String(selectedStop.id).toLowerCase().startsWith('pid_')) && (
                    <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                      isLightUi ? 'bg-slate-200/60 text-slate-600 border-slate-300/50' : 'bg-zinc-800/80 text-zinc-400 border-zinc-700/50'
                    }`}>
                      Strefa: {selectedStop.zone}
                    </span>
                  )}
                </div>

                {/* Right side controls: three dots, id, and star */}
                <div className="flex items-center gap-1.5 shrink-0 relative px-4">
                  {/* Three vertical dots share dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setShareMenuOpen(!shareMenuOpen)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border ${
                        isLightUi 
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200/80 hover:text-slate-800' 
                          : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-400 border-zinc-700/80 hover:text-white'
                      }`}
                      title="Udostępnij"
                    >
                      <MoreVertical className="h-4.5 w-4.5" />
                    </button>
                    
                    {shareMenuOpen && (
                      <div className={`absolute right-0 mt-1 w-44 border rounded-xl shadow-xl z-[1010] py-1 pointer-events-auto ${
                        isLightUi 
                          ? 'bg-white border-slate-200 text-slate-800' 
                          : 'bg-zinc-950 border-zinc-800 text-zinc-200'
                      }`}>
                        {/* Zone for Prague stops inside the three dots menu styled in gray */}
                        {(selectedStop.cityName === 'Praha' || (selectedStop as any).companyCode === 'PID' || String(selectedStop.id).toLowerCase().startsWith('u') || String(selectedStop.id).toLowerCase().startsWith('praha_') || String(selectedStop.id).toLowerCase().startsWith('pid_')) && selectedStop.zone && (
                          <div className={`px-3 py-1.5 text-xs font-bold border-b select-none ${
                            isLightUi 
                              ? 'text-slate-500 border-slate-100' 
                              : 'text-zinc-400 border-zinc-900'
                          }`}>
                            {language === 'pl' ? 'Strefa' : 'Zone'}: <span className="font-mono text-slate-400 font-extrabold ml-1">{selectedStop.zone}</span>
                          </div>
                        )}

                        <button
                          onClick={() => {
                            const shareUrl = `${window.location.origin}${window.location.pathname}?stop=${selectedStop.id}`;
                            let stopColor = '#4f46e5'; // Default indigo
                            if (stopLines && stopLines.length > 0) {
                              const lineId = stopLines[0];
                              const lineObj = LINES[lineId];
                              if (lineObj && lineObj.color) {
                                stopColor = lineObj.color;
                              }
                            }
                            navigator.clipboard.writeText(shareUrl).then(() => {
                              setShareToast({
                                visible: true,
                                message: language === 'pl' ? 'Pomyślnie skopiowano link!' : 'Successfully copied link!',
                                success: true,
                                color: stopColor
                              });
                              setTimeout(() => setShareToast(null), 3500);
                            }).catch(err => {
                              console.error("Failed to copy link:", err);
                              setShareToast({
                                visible: true,
                                message: language === 'pl' ? 'Nieudane kopiowanie linku!' : 'Failed to copy link!',
                                success: false,
                                color: '#ef4444'
                              });
                              setTimeout(() => setShareToast(null), 3500);
                            });
                            setShareMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs font-extrabold transition-colors flex items-center gap-2 cursor-pointer ${
                            isLightUi 
                              ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900' 
                              : 'text-zinc-200 hover:bg-zinc-800 hover:text-white'
                          }`}
                        >
                          <Share2 className="h-3.5 w-3.5 text-indigo-400" />
                          {language === 'pl' ? 'Udostępnij przystanek' : 'Share stop'}
                        </button>
                        <button
                          onClick={() => {
                            setStopPanelTab('timetable');
                            setTimetableSelectedLine(null);
                            setTimetableSubTab(getCurrentDayType());
                            setShareMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs font-extrabold transition-colors flex items-center gap-2 border-t cursor-pointer ${
                            isLightUi 
                              ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 border-slate-100' 
                              : 'text-zinc-200 hover:bg-zinc-800 hover:text-white border-zinc-900'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5 text-emerald-400" />
                          {language === 'pl' ? 'Rozkład jazdy' : 'Timetable'}
                        </button>

                        <div className={`border-t my-1 pt-1 ${isLightUi ? 'border-slate-100' : 'border-zinc-850'}`}>
                          <div className={`px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${isLightUi ? 'text-slate-400' : 'text-zinc-500'}`}>
                            {language === 'pl' ? 'Ustawienia panelu' : 'Panel settings'}
                          </div>
                          
                          {/* Toggle Fleet Number in stop panel */}
                          <button
                            onClick={() => {
                              const val = !showVehicleInStopPanel;
                              if (onShowVehicleInStopPanelChange) onShowVehicleInStopPanelChange(val);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${
                              isLightUi 
                                ? 'text-slate-700 hover:bg-slate-100' 
                                : 'text-zinc-200 hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-amber-500 font-extrabold">#</span>
                              {language === 'pl' ? 'Numer taborowy' : 'Fleet number'}
                            </span>
                            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                              showVehicleInStopPanel
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : (isLightUi ? 'bg-slate-200 text-slate-500' : 'bg-zinc-800 text-zinc-400')
                            }`}>
                              {showVehicleInStopPanel ? (language === 'pl' ? 'WŁ' : 'ON') : (language === 'pl' ? 'WYŁ' : 'OFF')}
                            </span>
                          </button>

                          {/* Toggle Brigade in stop panel */}
                          <button
                            onClick={() => {
                              const val = !showBrigadeInStopPanel;
                              if (onShowBrigadeInStopPanelChange) onShowBrigadeInStopPanelChange(val);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${
                              isLightUi 
                                ? 'text-slate-700 hover:bg-slate-100' 
                                : 'text-zinc-200 hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-blue-400 font-extrabold">B</span>
                              {language === 'pl' ? 'Numer brygady' : 'Brigade number'}
                            </span>
                            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                              showBrigadeInStopPanel
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : (isLightUi ? 'bg-slate-200 text-slate-500' : 'bg-zinc-800 text-zinc-400')
                            }`}>
                              {showBrigadeInStopPanel ? (language === 'pl' ? 'WŁ' : 'ON') : (language === 'pl' ? 'WYŁ' : 'OFF')}
                            </span>
                          </button>

                          {/* Toggle Delay Colors */}
                          <button
                            onClick={() => {
                              const val = !(colorMarkersByDelay || useDelayColorForPanel);
                              if (onColorMarkersByDelayChange) onColorMarkersByDelayChange(val);
                              if (onUseDelayColorForPanelChange) onUseDelayColorForPanelChange(val);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${
                              isLightUi 
                                ? 'text-slate-700 hover:bg-slate-100' 
                                : 'text-zinc-200 hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
                              {language === 'pl' ? 'Kolory opóźnień' : 'Delay colors'}
                            </span>
                            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                              (colorMarkersByDelay || useDelayColorForPanel)
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : (isLightUi ? 'bg-slate-200 text-slate-500' : 'bg-zinc-800 text-zinc-400')
                            }`}>
                              {(colorMarkersByDelay || useDelayColorForPanel) ? (language === 'pl' ? 'WŁ' : 'ON') : (language === 'pl' ? 'WYŁ' : 'OFF')}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Favorite (Star) */}
                  <button
                    onClick={() => toggleFavorite(selectedStop.id)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border ${
                      isLightUi 
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200/80 hover:text-slate-800' 
                        : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-400 border-zinc-700/80 hover:text-white'
                    }`}
                    title={favorites.includes(selectedStop.id) ? "Usuń z ulubionych" : "Dodaj do ulubionych"}
                  >
                    <Star className={`h-4.5 w-4.5 ${favorites.includes(selectedStop.id) ? 'fill-current text-amber-400' : ''}`} />
                  </button>

                  {/* Close button (X) */}
                  <button
                    onClick={() => onSelectStop(null)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border ${
                      isLightUi 
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200/80 hover:text-slate-800' 
                        : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-400 border-zinc-700/80 hover:text-white'
                    }`}
                    title="Zamknij"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>

              {/* Dynamic Body Content wrapper based on panelHeight */}
              <div 
                style={{ 
                  height: `${panelHeight - 59}px`
                }}
                className={`w-full overflow-hidden flex flex-col pointer-events-auto relative ${
                  isDraggingState ? 'transition-none' : 'transition-all duration-300'
                }`}
              >
                {/* Toast notifier for sharing */}
                {shareToastText && (
                  <div className="bg-emerald-500/20 border-b border-emerald-500/30 text-emerald-400 text-center py-1 text-xs font-bold animate-pulse z-[1015]">
                    {shareToastText}
                  </div>
                )}

                {/* Stop Panel Tab Bar */}
                <div className={`flex border-b shrink-0 ${isLightUi ? 'bg-white border-slate-200' : 'bg-zinc-900/95 border-zinc-800'}`}>
                  <button
                    id="stop-panel-tab-departures"
                    onClick={() => setStopPanelTab('departures')}
                    className={`flex-1 py-3 text-center text-xs font-black tracking-wider transition-all cursor-pointer relative ${
                      stopPanelTab === 'departures'
                        ? (isLightUi ? 'text-indigo-600' : 'text-emerald-400')
                        : (isLightUi ? 'text-slate-500 hover:text-slate-800' : 'text-zinc-400 hover:text-white')
                    }`}
                  >
                    {language === 'pl' ? 'ODJAZDY' : 'DEPARTURES'}
                    {stopPanelTab === 'departures' && (
                      <div
                        className={`absolute bottom-0 left-0 right-0 h-0.5 ${isLightUi ? 'bg-indigo-600' : 'bg-emerald-400'}`}
                      />
                    )}
                  </button>
                  <button
                    id="stop-panel-tab-timetable"
                    onClick={() => {
                      setStopPanelTab('timetable');
                      setTimetableSelectedLine(null);
                      setTimetableSubTab(getCurrentDayType());
                    }}
                    className={`flex-1 py-3 text-center text-xs font-black tracking-wider transition-all cursor-pointer relative ${
                      stopPanelTab === 'timetable'
                        ? (isLightUi ? 'text-indigo-600' : 'text-emerald-400')
                        : (isLightUi ? 'text-slate-500 hover:text-slate-800' : 'text-zinc-400 hover:text-white')
                    }`}
                  >
                    {language === 'pl' ? 'ROZKŁAD' : 'TIMETABLE'}
                    {stopPanelTab === 'timetable' && (
                      <div
                        className={`absolute bottom-0 left-0 right-0 h-0.5 ${isLightUi ? 'bg-indigo-600' : 'bg-emerald-400'}`}
                      />
                    )}
                  </button>
                </div>

                {stopPanelTab === 'departures' ? (
                  <div className="flex-1 flex flex-col overflow-hidden min-h-0">

                    {/* Special Diagnostic Test Panel for Stop Timetable */}
                    {enableStopTimetableTestPanel && selectedStop && (
                      <div className={`mx-3 my-2 p-3 rounded-xl flex flex-col gap-2 shadow-sm shrink-0 transition-all ${
                        isLightUi 
                          ? 'bg-amber-50/90 border border-amber-300 text-amber-950' 
                          : 'bg-amber-500/10 border border-amber-500/30 text-amber-200 shadow-inner'
                      }`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className={`w-2 h-2 rounded-full animate-ping ${isLightUi ? 'bg-amber-600' : 'bg-amber-400'}`} />
                            <span className={`text-[11px] font-black uppercase tracking-wider ${isLightUi ? 'text-amber-900' : 'text-amber-300'}`}>
                              PANEL TESTOWY ROZKŁADÓW PRZYSTANKU
                            </span>
                          </div>
                          <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase font-bold ${
                            isLightUi 
                              ? 'bg-amber-200/80 text-amber-950 border-amber-300' 
                              : 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                          }`}>
                            ID: {selectedStop.id}
                          </span>
                        </div>
                        <div className={`text-[10px] font-medium leading-relaxed ${isLightUi ? 'text-amber-900/90' : 'text-amber-100/80'}`}>
                          Testy pobierania rozkładu GTFS dla <strong className={isLightUi ? 'text-amber-950 font-black' : 'text-amber-300'}>{selectedStop.name}</strong>. Teren na żywo: <strong className={isLightUi ? 'text-amber-950 font-black' : 'text-amber-300'}>{departures.length}</strong> odj. | Dni powszednie: <strong className={isLightUi ? 'text-amber-950 font-black' : 'text-amber-300'}>{stopTimetableData?.weekdayDepartures?.length || 0}</strong> | Soboty: <strong className={isLightUi ? 'text-amber-950 font-black' : 'text-amber-300'}>{stopTimetableData?.saturdayDepartures?.length || 0}</strong> | Niedziele/Święta: <strong className={isLightUi ? 'text-amber-950 font-black' : 'text-amber-300'}>{stopTimetableData?.sundayDepartures?.length || 0}</strong>
                        </div>
                        <div className={`flex items-center gap-2 pt-1 border-t ${isLightUi ? 'border-amber-200' : 'border-amber-500/20'}`}>
                          <button 
                            id="btn-refresh-stop-timetable-test"
                            onClick={() => {
                              runStopDiagnosticTest(selectedStop);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 transition-all cursor-pointer ${
                              isLightUi
                                ? 'bg-white hover:bg-amber-100/80 text-amber-900 border-amber-300 shadow-xs'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            <RefreshCw className={`w-3 h-3 ${isRefreshingDiagnosticTest ? 'animate-spin' : ''}`} />
                            <span>Powtórz test</span>
                          </button>
                          <button 
                            id="btn-info-stop-timetable-test"
                            onClick={() => {
                              setIsStopDiagnosticModalOpen(true);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 transition-all cursor-pointer ${
                              isLightUi
                                ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600 shadow-xs'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            <Info className="w-3 h-3" />
                            <span>Szczegóły danych</span>
                          </button>
                        </div>
                      </div>
                    )}



                    {/* Loading Indicator */}
                {(loadingRealDepartures || loadingStopTimetable || loadingOfflineDepartures) && departures.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-10 gap-3">
                    <div className="h-5 w-5 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin"></div>
                    <span className="text-[11px] text-zinc-400 font-bold">Pobieranie odjazdów na żywo i rozkładu...</span>
                  </div>
                )}

                {/* Departures List with dynamic height scroll */}
                {!((loadingRealDepartures || loadingStopTimetable) && departures.length === 0) && (
                  <div 
                    onScroll={handleDeparturesScroll}
                    className={`flex-1 overflow-y-auto px-0 sm:px-4 py-0.5 divide-y custom-scrollbar select-text ${
                      isLightUi ? 'divide-slate-200/50' : 'divide-zinc-800/60'
                    }`}
                  >
                  {displayedDepartures.length === 0 ? (
                    <div className="text-center py-8 text-zinc-500 text-xs font-semibold">
                      {language === 'pl' ? 'Brak zaplanowanych odjazdów w najbliższym czasie.' : 'No scheduled departures in the near future.'}
                    </div>
                  ) : (
                    <>
                      {displayedDepartures.slice(0, stopDeparturesLimit).map((dep, idx) => {
                        // Determine if GPS is active (only strip vehicle/GPS for tomorrow's departures)
                        const isTomorrow = dep.isTomorrow || (dep.dayLabel && (dep.dayLabel.toLowerCase().includes('jutro') || dep.dayLabel.toLowerCase().includes('tomorrow')));
                        const matchingVehicle = isTomorrow ? null : dep.matchingVehicle;
                        const hasGps = isTomorrow ? false : dep.hasGps;
                        const hasLiveDelay = !!hasGps && !(matchingVehicle && (matchingVehicle as any).isOffline);

                        // Categorization according to requirements:
                        // Category 1: Opóźniony / Przed czasem / Przyspieszony / O czasie (active vehicle on this trip)
                        // Category 2: Na bieżąco (tracked vehicle doing another course / on break)
                        // Category 3: Brak danych o opóźnieniu (scheduled only / no GPS)
                        let depCategory: 1 | 2 | 3 = 3;
                        let statusColorClass = '';
                        let delayLabelText = '';
                        let isNoGpsData = false;

                        let depDelayHex = '';
                        if (dep.isDoingAnotherCourse && matchingVehicle && !(matchingVehicle as any).isOffline) {
                          depCategory = 2;
                          statusColorClass = isLightUi ? 'text-slate-500 font-semibold' : 'text-zinc-400 font-semibold';
                          delayLabelText = language === 'pl' ? 'Na bieżąco' : 'Live';
                        } else if (hasLiveDelay) {
                          depCategory = 1;
                          const delayInMinutes = dep.delay; // already divided by 60 and rounded
                          depDelayHex = getDelayColorHex(delayInMinutes, colorMarkersByDelay, invertedPunctuality);
                          if (delayInMinutes > 0) {
                            statusColorClass = 'font-extrabold';
                            delayLabelText = language === 'pl' ? `Opóźniony ${delayInMinutes} min` : `Delayed ${delayInMinutes} min`;
                          } else if (delayInMinutes < 0) {
                            statusColorClass = 'font-extrabold';
                            const minsAhead = Math.abs(delayInMinutes);
                            delayLabelText = language === 'pl' ? `Przyspieszony ${minsAhead} min` : `${minsAhead} min ahead`;
                          } else {
                            statusColorClass = 'font-extrabold';
                            delayLabelText = language === 'pl' ? 'O czasie' : 'On time';
                          }
                        } else if (matchingVehicle && !(matchingVehicle as any).isOffline) {
                          depCategory = 2;
                          statusColorClass = isLightUi ? 'text-slate-500 font-semibold' : 'text-zinc-400 font-semibold';
                          delayLabelText = language === 'pl' ? 'Na bieżąco' : 'Live';
                        } else {
                          depCategory = 3;
                          statusColorClass = isLightUi ? 'text-slate-400 font-medium' : 'text-zinc-500 font-medium';
                          delayLabelText = dep.isScheduledOnly
                            ? (language === 'pl' ? 'Rozkładowy' : 'Scheduled')
                            : (language === 'pl' ? 'Brak danych o opóźnieniu' : 'No delay data');
                          isNoGpsData = true;
                        }

                        const isDifferent = dep.scheduledTime !== dep.estimatedTime;
                        const depId = `${dep.lineId}-${dep.scheduledTime}-${idx}`;
                        const depLineColor = getCustomLineColor(dep.lineName || dep.routeShortName || dep.lineId) || stopPanelDynamicColor;

                        return (
                          <div 
                            key={`${dep.lineId}-${idx}`} 
                            data-dep-idx={idx}
                            className={`flex flex-col border-b last:border-0 select-none ${
                              isLightUi ? 'border-slate-100' : 'border-zinc-850/40'
                            }`}
                          >
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                if ((e.target as HTMLElement).closest('button')) return;

                                if (depCategory === 1 && matchingVehicle) {
                                  const now = Date.now();
                                  const lastClick = stopPanelClickTimerRef.current;

                                  if (lastClick && lastClick.id === depId && (now - lastClick.time < 450)) {
                                    // Category 1 - 2 KLIK: Wejście w panel pojazdu
                                    stopPanelClickTimerRef.current = null;
                                    handleShowVehicleWithSpecificCourse(dep, matchingVehicle);
                                  } else {
                                    // Category 1 - 1 KLIK: Pokazanie pojazdu na mapie
                                    stopPanelClickTimerRef.current = { id: depId, time: now };
                                    setTrackedVehicleFromStopPanel(matchingVehicle);
                                    setFollowing(true);
                                    if (mapRef.current) {
                                      const offsetCoords = getOffsetLatLng(matchingVehicle.lat, matchingVehicle.lng, panelHeight / 2);
                                      safeFlyTo(offsetCoords, Math.max(mapRef.current.getZoom(), 16));
                                    }
                                  }
                                } else {
                                  // Category 2 & 3: 1 KLIK otwiera panel (rozwija opcje)
                                  const isExpanding = expandedOfflineDepId !== depId;
                                  setExpandedOfflineDepId(isExpanding ? depId : null);
                                }
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                if (depCategory === 1 && matchingVehicle) {
                                  // Category 1 - 2 KLIK backup: Wejście w panel
                                  stopPanelClickTimerRef.current = null;
                                  handleShowVehicleWithSpecificCourse(dep, matchingVehicle);
                                }
                              }}
                              className={`py-3 flex items-center justify-between gap-2 sm:gap-4 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 rounded-none sm:rounded-xl px-1 sm:px-2 transition-all duration-150 border-2 ${
                                expandedOfflineDepId === depId
                                  ? 'border-indigo-500/20 bg-indigo-500/5'
                                  : (matchingVehicle && (
                                      (trackedVehicleFromStopPanel && trackedVehicleFromStopPanel.id === matchingVehicle.id) ||
                                      (selectedVehicle && selectedVehicle.id === matchingVehicle.id)
                                    ))
                                    ? 'border-indigo-500/35 bg-indigo-500/8'
                                    : 'border-transparent'
                              }`}
                            >
                              {/* Left Column: Line info and Destination */}
                              <div className="flex flex-col gap-1 sm:gap-1.5 min-w-0 flex-1 text-left">
                                {/* Row 1: Transport Icon, Line Badge, Direction */}
                                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                  {/* Circle type icon (matching transport type) */}
                                  <div 
                                    className="w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0 shadow"
                                    style={{ backgroundColor: depLineColor }}
                                  >
                                    {dep.type === 'tram' ? (
                                      <svg className="h-3 w-3 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5-1.5zm5-4.5H7V9h10v5z" />
                                      </svg>
                                    ) : dep.type === 'train' || isTrainType || isTrainStop ? (
                                      <Train className="h-3 w-3 text-white stroke-[2.5]" />
                                    ) : (
                                      <i className="fa-solid fa-bus-simple text-[10px] text-white"></i>
                                    )}
                                  </div>

                                  {/* Line badge pill clickable square */}
                                  <div
                                    className={`px-1.5 py-0.5 rounded-md flex items-center justify-center font-black text-[10px] text-white shrink-0 shadow-sm min-w-[24px] select-none`}
                                    style={{ backgroundColor: depLineColor }}
                                  >
                                    {(() => {
                                      const rawBrig = dep.matchingVehicle?.brigade || dep.vehicleService || dep.brigade;
                                      if (!rawBrig) return dep.lineName;
                                      const str = String(rawBrig).trim();
                                      const cleanBrig = str.includes('-') ? str.split('-')[1] : str;
                                      return cleanBrig ? `${dep.lineName}/${cleanBrig}` : dep.lineName;
                                    })()}
                                  </div>

                                  {/* Direction / destination */}
                                  <span 
                                    className={`font-extrabold text-xs truncate tracking-wide flex-1 min-w-0 ${
                                      isLightUi ? 'text-slate-900' : 'text-zinc-100'
                                    }`}
                                  >
                                    {cleanDestinationName(dep.direction)}
                                  </span>
                                </div>
   
                                {/* Row 2: Delay info, GPS status */}
                                <div className={`flex items-center gap-1 sm:gap-1.5 pl-0.5 text-[10px] md:text-[11px] font-semibold min-w-0 ${
                                  isLightUi ? 'text-slate-500' : 'text-zinc-400'
                                }`}>
                                  {delayLabelText ? (
                                    <>
                                      {isNoGpsData ? (
                                        <span className="relative inline-flex items-center justify-center shrink-0 select-none pointer-events-none mr-0.5" title="Brak sygnału GPS">
                                          <i className="fa-solid fa-wifi text-[12px] leading-none text-red-500" style={{ color: '#ef4444' }}></i>
                                          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                            <span className="w-[125%] h-[2px] bg-red-600 rounded-full rotate-[-45deg]" style={{ backgroundColor: '#ef4444', boxShadow: '0 0 1.5px rgba(0,0,0,0.9)' }}></span>
                                          </span>
                                        </span>
                                      ) : (
                                        <svg className={`w-3.5 h-3.5 shrink-0 fill-current ${statusColorClass}`} style={depDelayHex ? { color: depDelayHex } : undefined} viewBox="0 0 24 24">
                                          <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4m8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7" />
                                        </svg>
                                      )}
                                      <span className={`${statusColorClass} font-extrabold truncate`} style={depDelayHex ? { color: depDelayHex } : undefined}>{delayLabelText}</span>
                                      <span className={`${isLightUi ? 'text-slate-400' : 'text-zinc-500'} font-normal mx-0.5`}>·</span>
                                    </>
                                  ) : (
                                    <>
                                      <svg className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" viewBox="0 0 24 24" style={{ overflow: 'visible' }}>
                                        <path fill="currentColor" d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4m8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7" />
                                        <line x1="3" y1="21" x2="21" y2="3" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
                                      </svg>
                                      <span className={`${isLightUi ? 'text-slate-400' : 'text-zinc-500'} font-normal mx-0.5`}>·</span>
                                    </>
                                  )}

                                  {isDifferent && hasGps ? (
                                    <span className="flex items-center gap-1 font-mono">
                                      <span className={`line-through text-[9px] md:text-[10px] ${isLightUi ? 'text-slate-400' : 'text-zinc-500'} opacity-75`}>
                                        {dep.scheduledTime}
                                      </span>
                                      <span className={`text-[12px] md:text-[13px] font-black ${statusColorClass}`} style={depDelayHex ? { color: depDelayHex } : undefined}>
                                        {dep.estimatedTime}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className={`font-mono font-bold text-[11px] md:text-[12px] ${isLightUi ? 'text-slate-600' : 'text-zinc-300'}`}>
                                      {dep.scheduledTime}
                                    </span>
                                  )}

                                  {dep.dayLabel && (
                                    <>
                                      <span className={`${isLightUi ? 'text-slate-400' : 'text-zinc-500'} font-normal mx-0.5`}>·</span>
                                      <span className={`px-1.5 py-0.5 rounded font-black text-[9px] uppercase tracking-wide shrink-0 ${
                                        dep.dayLabel.toLowerCase().includes('jutro') || dep.dayLabel.toLowerCase().includes('tomorrow')
                                          ? (isLightUi ? 'bg-indigo-600 text-white shadow-xs' : 'bg-indigo-500 text-white shadow-xs')
                                          : dep.dayLabel.toLowerCase().includes('minion') || dep.dayLabel.toLowerCase().includes('past')
                                          ? (isLightUi ? 'bg-slate-200 text-slate-600' : 'bg-zinc-800 text-zinc-400')
                                          : 'bg-amber-500/15 text-amber-500 dark:text-amber-400'
                                      }`}>
                                        {dep.dayLabel}
                                      </span>
                                    </>
                                  )}

                                  {showVehicleInStopPanel && (dep.matchingVehicle?.sideNumber || dep.vehicleCode) && (
                                    <>
                                      <span className={`${isLightUi ? 'text-slate-400' : 'text-zinc-500'} font-normal mx-0.5`}>·</span>
                                      <span className={`px-1 sm:px-2 py-0.5 rounded font-black text-[10px] sm:text-[11px] md:text-[12px] uppercase tracking-wide shrink-0 ${
                                        isLightUi 
                                          ? 'bg-slate-200/90 text-slate-900 border border-slate-350 shadow-sm' 
                                          : 'bg-zinc-800 text-white border border-zinc-700 shadow-sm'
                                      }`}>
                                        #{(dep.matchingVehicle?.sideNumber || dep.vehicleCode)}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
   
                              {/* Right Column: Large Arrival Countdown (Split into Number and unit) */}
                              <div className="flex flex-col items-end shrink-0 text-right pr-1 select-none min-w-[36px]">
                                {dep.arrivalTimeMinutes === 0 ? (
                                  <span className={`text-lg md:text-xl font-black tracking-tight font-sans ${
                                    isLightUi ? 'text-slate-900' : 'text-white'
                                  }`}>
                                    {language === 'pl' ? 'teraz' : 'now'}
                                  </span>
                                ) : dep.arrivalTimeMinutes < 0 ? (
                                  <div className="flex flex-col items-end leading-tight">
                                    {Math.abs(dep.arrivalTimeMinutes) >= 60 ? (
                                      <span className={`text-xs md:text-sm font-black tracking-tight font-sans ${
                                        isLightUi ? 'text-amber-700' : 'text-amber-400'
                                      }`}>
                                        {Math.floor(Math.abs(dep.arrivalTimeMinutes) / 60)}h {Math.abs(dep.arrivalTimeMinutes) % 60 > 0 ? `${Math.abs(dep.arrivalTimeMinutes) % 60} min` : ''}
                                      </span>
                                    ) : (
                                      <span className={`text-sm md:text-base font-black tracking-tight font-sans ${
                                        isLightUi ? 'text-amber-700' : 'text-amber-400'
                                      }`}>
                                        {Math.abs(dep.arrivalTimeMinutes)} min
                                      </span>
                                    )}
                                    <span className={`text-[10px] font-medium leading-tight ${
                                      isLightUi ? 'text-slate-500' : 'text-zinc-400'
                                    }`}>
                                      {language === 'pl' ? 'temu' : 'ago'}
                                    </span>
                                  </div>
                                ) : dep.arrivalTimeMinutes >= 60 ? (
                                  <div className="flex flex-col items-end leading-tight">
                                    <span className={`text-xs md:text-sm font-black tracking-tight font-sans ${
                                      isLightUi ? 'text-indigo-700' : 'text-indigo-400'
                                    }`}>
                                      {Math.floor(dep.arrivalTimeMinutes / 60)}h {dep.arrivalTimeMinutes % 60 > 0 ? `${dep.arrivalTimeMinutes % 60}m` : ''}
                                    </span>
                                    <span className={`text-[10px] font-medium leading-tight ${
                                      isLightUi ? 'text-slate-500' : 'text-zinc-400'
                                    }`}>
                                      {language === 'pl' ? 'za' : 'in'}
                                    </span>
                                  </div>
                                ) : (
                                  <>
                                    <span className={`text-lg md:text-xl font-black tracking-tight font-sans leading-none ${
                                      isLightUi ? 'text-slate-900' : 'text-white'
                                    }`}>
                                      {dep.arrivalTimeMinutes}
                                    </span>
                                    <span className={`text-[10px] md:text-[11px] font-medium leading-normal ${
                                      isLightUi ? 'text-slate-500' : 'text-zinc-400'
                                    }`}>
                                      min
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Expanded actions section for Category 2 and Category 3 */}
                            {expandedOfflineDepId === depId && (
                              <div className="px-3 pb-3 pt-1 animate-fade-in-custom">
                                {depCategory === 2 && matchingVehicle ? (
                                  /* Category 2: Na bieżąco, pojazd robi inny kurs / ma przerwę -> TWO buttons: Pokaż pojazd + Pokaż trasę */
                                  <div className="grid grid-cols-2 gap-2 mt-2">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleShowVehicleWithSpecificCourse(dep, matchingVehicle);
                                      }}
                                      className={`py-3 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                                        isLightUi
                                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                          : 'bg-emerald-950/25 hover:bg-emerald-950/45 text-emerald-300 border-emerald-900/60'
                                      }`}
                                    >
                                      <Eye className="h-4 w-4 text-emerald-500 shrink-0" />
                                      <span>{language === 'pl' ? 'Pokaż pojazd' : 'Show vehicle'}</span>
                                    </button>

                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleShowCourse(dep, depId);
                                      }}
                                      disabled={loadingOfflineCourseId !== null}
                                      className={`py-3 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                                        isLightUi
                                          ? 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 shadow-xs'
                                          : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-100 border-zinc-700/60 shadow-xs'
                                      }`}
                                    >
                                      {loadingOfflineCourseId === depId ? (
                                        <RefreshCw className="h-4 w-4 animate-spin text-slate-400" />
                                      ) : (
                                        <svg className="w-4 h-4 text-indigo-500 shrink-0" viewBox="0 0 24 24">
                                          <path fill="currentColor" d="m9.78 11.16-1.42 1.42c-.68-.69-1.34-1.58-1.79-2.94l1.94-.49c.32.89.77 1.5 1.27 2.01M11 6 7 2 3 6h3.02c.02.81.08 1.54.19 2.17l1.94-.49C8.08 7.2 8.03 6.63 8.02 6zm10 0-4-4-4 4h2.99c-.1 3.68-1.28-4.75-2.54 5.88-.5.44-1.01.92-1.45 1.55-.34-.49-.73-.88-1.13-1.24L9.46 13.6c.93.85 1.54 1.54 1.54 3.4v5h2v-5c0-2.02.71-2.66 1.79-3.63 1.38-1.24 3.08-2.78 3.2-7.37z" />
                                        </svg>
                                      )}
                                      <span>{language === 'pl' ? 'Pokaż trasę' : 'Show route'}</span>
                                    </button>
                                  </div>
                                ) : (
                                  /* Category 3: Brak danych o opóźnieniu -> ONE button: Pokaż trasę */
                                  <div className="mt-2">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleShowCourse(dep, depId);
                                      }}
                                      disabled={loadingOfflineCourseId !== null}
                                      className={`w-full py-3.5 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                                        isLightUi
                                          ? 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 shadow-xs'
                                          : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-100 border-zinc-700/60 shadow-xs'
                                      }`}
                                    >
                                      {loadingOfflineCourseId === depId ? (
                                        <RefreshCw className="h-4.5 w-4.5 animate-spin text-slate-400" />
                                      ) : (
                                        <svg className="w-4.5 h-4.5 text-indigo-500 shrink-0" viewBox="0 0 24 24">
                                          <path fill="currentColor" d="m9.78 11.16-1.42 1.42c-.68-.69-1.34-1.58-1.79-2.94l1.94-.49c.32.89.77 1.5 1.27 2.01M11 6 7 2 3 6h3.02c.02.81.08 1.54.19 2.17l1.94-.49C8.08 7.2 8.03 6.63 8.02 6zm10 0-4-4-4 4h2.99c-.1 3.68-1.28-4.75-2.54 5.88-.5.44-1.01.92-1.45 1.55-.34-.49-.73-.88-1.13-1.24L9.46 13.6c.93.85 1.54 1.54 1.54 3.4v5h2v-5c0-2.02.71-2.66 1.79-3.63 1.38-1.24 3.08-2.78 3.2-7.37z" />
                                        </svg>
                                      )}
                                      <span>{language === 'pl' ? 'Pokaż trasę' : 'Show route'}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {(displayedDepartures.length > stopDeparturesLimit || loadedDaysCount < 7) && (
                        <div className="py-2 px-1 text-center my-1 shrink-0">
                          <button
                            id="btn-load-more-stop-departures"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStopDeparturesLimit(prev => prev + 50);
                              if (stopDeparturesLimit + 50 >= displayedDepartures.length && loadedDaysCount < 7) {
                                setLoadedDaysCount(prev => Math.min(7, prev + 1));
                              }
                            }}
                            className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                              isLightUi
                                ? 'bg-slate-200 hover:bg-slate-300 text-slate-800 border-slate-300 shadow-xs'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 shadow-xs'
                            }`}
                          >
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>{language === 'pl' ? 'Załaduj więcej' : (language === 'cs' ? 'Načíst další' : 'Load more')}</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
                )}
              </div>
              ) : (
                <div className={`flex-1 flex flex-col min-h-0 relative overflow-hidden ${isLightUi ? 'bg-slate-50 text-slate-900' : 'bg-zinc-900/30 text-zinc-100'}`}>
                  <AnimatePresence mode="popLayout" initial={false} custom={timetableSlideDir}>
                    {/* Timetable main selection */}
                    {!timetableSelectedLine ? (
                      <motion.div 
                        key="select-line"
                        initial="enter"
                        animate="center"
                        exit="exit"
                        custom={timetableSlideDir}
                        variants={slideVariants}
                        className="absolute inset-0 flex flex-col min-h-0"
                      >
                        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-4 space-y-4 text-center">
                          <h3 className={`font-extrabold text-[13px] uppercase tracking-widest ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>{language === 'pl' ? 'Wybierz Linię' : 'Select Line'}</h3>
                          <div className="flex flex-wrap justify-center gap-2 max-w-sm mx-auto">
                            {(() => {
                              const lineMap = new Map<string, { id: string; name: string; type: string; color: string }>();

                              const isDummyStop = selectedStop ? Boolean(
                                (selectedStop as any)?.isCustomDummy ||
                                (selectedStop as any)?.isDummy ||
                                (customStops && customStops[selectedStop.id]) ||
                                selectedStop.id?.includes('dummy') ||
                                selectedStop.id?.includes('custom_')
                              ) : false;

                              if (isDummyStop && selectedStop) {
                                // 1. Lines explicitly listed in cStop.lines
                                const cStop = (customStops && customStops[selectedStop.id]) || (selectedStop as any);
                                if (cStop && Array.isArray(cStop.lines)) {
                                  cStop.lines.forEach((lId: string) => {
                                    const name = String(lId).trim().toUpperCase();
                                    if (name && !lineMap.has(name)) {
                                      lineMap.set(name, {
                                        id: name,
                                        name: name,
                                        type: cStop.vehicleType || 'bus',
                                        color: cStop.color || '#f59e0b'
                                      });
                                    }
                                  });
                                }

                                // 2. Lines from explicit departures on cStop
                                if (cStop && Array.isArray(cStop.departures)) {
                                  cStop.departures.forEach((d: any) => {
                                    const name = String(d.lineId || '').trim().toUpperCase();
                                    if (name && !lineMap.has(name)) {
                                      lineMap.set(name, {
                                        id: name,
                                        name: name,
                                        type: cStop.vehicleType || 'bus',
                                        color: cStop.color || '#f59e0b'
                                      });
                                    }
                                  });
                                }

                                // 3. Custom routes passing through this dummy stop
                                if (customRoutes) {
                                  Object.values(customRoutes).forEach((r: any) => {
                                    const sId = selectedStop.id;
                                    const csId = cStop?.id;
                                    const passesStop =
                                      (r?.stopIds && (r.stopIds.includes(sId) || (csId && r.stopIds.includes(csId)))) ||
                                      (r?.returnStopIds && (r.returnStopIds.includes(sId) || (csId && r.returnStopIds.includes(csId))));

                                    if (passesStop) {
                                      const lineName = (r.lineId || r.name || '').trim().toUpperCase();
                                      if (lineName && !lineMap.has(lineName)) {
                                        lineMap.set(lineName, {
                                          id: lineName,
                                          name: lineName,
                                          type: 'bus',
                                          color: r.color || '#f59e0b'
                                        });
                                      }
                                    }
                                  });
                                }
                              } else {
                                // Regular GTFS Stop logic
                                if (selectedStop) {
                                  const stopLines = getLinesForStop(selectedStop.id, selectedStop.name);
                                  stopLines.forEach((lId: string) => {
                                    const normId = normalizeLineId ? normalizeLineId(lId) : lId;
                                    const lineObj = LINES[lId] || LINES[normId];
                                    const name = lineObj?.name || lId;
                                    if (!lineMap.has(name)) {
                                      lineMap.set(name, {
                                        id: lId,
                                        name: name,
                                        type: lineObj?.type || 'bus',
                                        color: getCustomLineColor(name) || lineObj?.color || '#3b82f6'
                                      });
                                    }
                                  });
                                }

                                if (stopTimetableData) {
                                  const allDeps = [
                                    ...(stopTimetableData.todayDepartures || []),
                                    ...(stopTimetableData.tomorrowDepartures || []),
                                    ...(stopTimetableData.weekdayDepartures || []),
                                    ...(stopTimetableData.saturdayDepartures || []),
                                    ...(stopTimetableData.sundayDepartures || [])
                                  ];
                                  allDeps.forEach((dep: any) => {
                                    const lineName = String(dep.routeShortName || dep.routeId || dep.line || dep.name || '').trim();
                                    if (lineName && !lineMap.has(lineName)) {
                                      const lineObj = LINES[lineName];
                                      lineMap.set(lineName, {
                                        id: lineName,
                                        name: lineName,
                                        type: dep.type || lineObj?.type || 'bus',
                                        color: getCustomLineColor(lineName) || lineObj?.color || '#3b82f6'
                                      });
                                    }
                                  });
                                }

                                (departures || []).forEach((dep: any) => {
                                  const lineName = String(dep.routeId || dep.line || dep.routeShortName || '').trim();
                                  if (lineName && !lineMap.has(lineName)) {
                                    const lineObj = LINES[lineName];
                                    lineMap.set(lineName, {
                                      id: lineName,
                                      name: lineName,
                                      type: dep.type || lineObj?.type || 'bus',
                                      color: getCustomLineColor(lineName) || lineObj?.color || '#3b82f6'
                                    });
                                  }
                                });
                              }

                              if (isTrainType && !lineMap.has('S1')) {
                                lineMap.set('S1', {
                                  id: 'S1',
                                  name: 'S1',
                                  type: 'train',
                                  color: '#10b981'
                                });
                              }

                              const uniqueLines = Array.from(lineMap.values()).sort((a, b) => {
                                const numA = parseInt(a.name, 10);
                                const numB = parseInt(b.name, 10);
                                if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
                                return a.name.localeCompare(b.name);
                              });

                              if (uniqueLines.length === 0) {
                                return (
                                  <div className={`py-6 text-xs font-bold ${isLightUi ? 'text-slate-500' : 'text-zinc-400'}`}>
                                    {language === 'pl' ? 'Brak linii dla tego przystanku' : 'No lines found for this stop'}
                                  </div>
                                );
                              }

                              return uniqueLines.map((line, idx) => {
                                const isTram = line.type === 'tram';
                                const isTrainLine = line.type === 'train';
                                const btnColor = getCustomLineColor(line.name) || line.color || (isTram ? (customTramColor || '#F7941F') : (isTrainLine ? '#10b981' : (customBusColor || '#bd202e')));

                                return (
                                  <button
                                    key={`sel-line-${line.id || line.name}-${idx}`}
                                    onClick={() => {
                                      setTimetableSlideDir(1);
                                      setTimetableSelectedLine(line.name);
                                    }}
                                    style={{ borderColor: btnColor, color: btnColor }}
                                    className={`flex items-center gap-2 px-4 py-2 border rounded-xl font-extrabold transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xs ${
                                      isLightUi ? 'bg-white hover:bg-slate-100 border-slate-300' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
                                    }`}
                                  >
                                    {isTram ? (
                                      <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" style={{ color: btnColor }}>
                                        <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5-1.5zm5-4.5H7V9h10v5z" />
                                      </svg>
                                    ) : isTrainLine || line.type === 'train' || isTrainStop ? (
                                      <Train className="h-4 w-4" style={{ color: btnColor }} />
                                    ) : (
                                      <i className="fa-solid fa-bus text-xs" style={{ color: btnColor }} />
                                    )}
                                    <span className="text-sm font-black">{line.name}</span>
                                  </button>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                        <motion.div
                          key="line-detail"
                          custom={timetableSlideDir}
                          variants={slideVariants}
                          initial="enter"
                          animate="center"
                          exit="exit"
                          className="w-full flex-1 flex flex-col overflow-hidden min-h-0"
                        >
                          {/* Timetable Header */}
                          {(() => {
                            const lineObj = LINES[timetableSelectedLine] || { color: '#3b82f6', type: 'bus' };
                            return (
                              <div className={`flex items-center gap-3 px-4 py-3 border-b shrink-0 ${isLightUi ? 'bg-white border-slate-200 text-slate-900 shadow-xs' : 'bg-zinc-950/50 border-zinc-850 text-zinc-100'}`}>
                                <button
                                  onClick={() => {
                                    setTimetableSlideDir(-1);
                                    setTimetableSelectedLine(null);
                                  }}
                                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                                    isLightUi ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-zinc-800 text-zinc-300'
                                  }`}
                                >
                                  <ArrowLeft className="h-4 w-4 stroke-[3]" />
                                </button>
                                
                                <div 
                                  className="flex items-center gap-1 px-2 py-0.5 rounded text-white font-black text-xs shadow-sm shrink-0"
                                  style={{ backgroundColor: lineObj.color }}
                                >
                                  {lineObj.type === 'tram' ? (
                                    <svg className="h-3 w-3 text-white fill-current" viewBox="0 0 24 24">
                                      <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5-1.5zm5-4.5H7V9h10v5z" />
                                    </svg>
                                  ) : String(lineObj.type) === 'train' || isTrainType || isTrainStop ? (
                                    <Train className="h-3 w-3 text-white stroke-[2.5]" />
                                  ) : (
                                    <i className="fa-solid fa-bus text-[10px] text-white" />
                                  )}
                                  <span>{timetableSelectedLine}</span>
                                </div>

                                <span className={`font-extrabold text-sm truncate flex-1 text-left ${isLightUi ? 'text-slate-900' : 'text-zinc-100'}`}>
                                  {language === 'pl' ? `Rozkład jazdy ${selectedStop.name}` : `Timetable ${selectedStop.name}`}
                                </span>
                              </div>
                            );
                          })()}

                          {/* Timetable Days Tab Selector */}
                          <div className={`grid grid-cols-3 border-b text-center shrink-0 ${isLightUi ? 'bg-slate-100/70 border-slate-200' : 'bg-zinc-950/20 border-zinc-850'}`}>
                            {(['weekday', 'saturday', 'sunday'] as const).map(tab => {
                              let label = '';
                              if (tab === 'weekday') label = language === 'pl' ? 'DNI ROBOCZE' : 'WEEKDAYS';
                              else if (tab === 'saturday') label = language === 'pl' ? 'SOBOTY' : 'SATURDAYS';
                              else label = language === 'pl' ? 'NIEDZIELE I ŚWIĘTA' : 'SUNDAYS & HOLIDAYS';

                              const isActive = timetableSubTab === tab;
                              return (
                                <button
                                  key={tab}
                                  onClick={() => setTimetableSubTab(tab)}
                                  className={`py-3.5 text-[10px] sm:text-xs font-black tracking-wider transition-all cursor-pointer relative ${
                                    isActive
                                      ? (isLightUi ? 'text-indigo-600 font-black' : 'text-emerald-400 font-black')
                                      : (isLightUi ? 'text-slate-600 hover:text-slate-900 font-bold' : 'text-zinc-400 hover:text-white')
                                  }`}
                                >
                                  {label}
                                  {isActive && (
                                    <div
                                      className={`absolute bottom-0 left-4 right-4 h-0.5 ${isLightUi ? 'bg-indigo-600' : 'bg-emerald-400'}`}
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {/* Timetable Hours & Minutes list */}
                          <div className="flex-1 overflow-y-auto relative min-h-0">
                            {stopPanelTimetableLoading ? (
                              <div className="flex flex-col items-center justify-center py-12 gap-3">
                                <div className={`h-5 w-5 border-2 rounded-full animate-spin ${isLightUi ? 'border-indigo-600 border-t-transparent' : 'border-zinc-500 border-t-transparent'}`} />
                                <span className={`text-[11px] font-bold ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>
                                  {language === 'pl' ? 'Pobieranie rozkładu...' : 'Fetching timetable...'}
                                </span>
                              </div>
                            ) : (
                              (() => {
                                const groupedDeps: { [hour: number]: any[] } = {};
                                for (let h = 0; h <= 23; h++) {
                                  groupedDeps[h] = [];
                                }
                                stopPanelTimetableDeps.forEach(dep => {
                                  const timeStr = dep.departureTime || '';
                                  const [hStr, mStr] = timeStr.split(':');
                                  if (hStr && mStr) {
                                    const hour = parseInt(hStr, 10);
                                    if (!groupedDeps[hour]) {
                                      groupedDeps[hour] = [];
                                    }
                                    groupedDeps[hour].push({
                                      minute: mStr,
                                      hour,
                                      time: timeStr,
                                      ...dep
                                    });
                                  }
                                });

                                Object.keys(groupedDeps).forEach(hourKey => {
                                  const h = parseInt(hourKey, 10);
                                  groupedDeps[h].sort((a, b) => a.minute.localeCompare(b.minute));
                                });

                                const hours = Object.keys(groupedDeps)
                                  .map(Number)
                                  .sort((a, b) => {
                                    const normalA = a < 4 ? a + 24 : a;
                                    const normalB = b < 4 ? b + 24 : b;
                                    return normalA - normalB;
                                  });

                                return (
                                  <table className="w-full border-collapse text-left text-xs font-semibold">
                                    <thead>
                                      <tr className={`border-b ${isLightUi ? 'bg-slate-100 border-slate-200 text-slate-800' : 'bg-zinc-950/10 border-zinc-850/40 text-zinc-400'}`}>
                                        <th className={`px-4 py-2 border-r font-black text-center w-16 select-none ${isLightUi ? 'border-slate-200 text-slate-800' : 'border-zinc-800 text-zinc-400'}`}>
                                          {language === 'pl' ? 'Godzina' : 'Hour'}
                                        </th>
                                        <th className={`px-4 py-2 font-black text-left select-none ${isLightUi ? 'text-slate-800' : 'text-zinc-400'}`}>
                                          {language === 'pl' ? 'Minuty' : 'Minutes'}
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className={`divide-y ${isLightUi ? 'divide-slate-200' : 'divide-zinc-850/50'}`}>
                                      {hours.filter(hour => (groupedDeps[hour] || []).length > 0).map(hour => {
                                        const hourDeps = groupedDeps[hour] || [];
                                        return (
                                          <tr key={hour} className={isLightUi ? 'hover:bg-slate-100/60' : 'hover:bg-white/[0.01]'}>
                                            <td className={`px-4 py-2.5 font-bold text-center border-r select-none ${
                                              isLightUi ? 'border-slate-200 bg-slate-100/70 text-slate-900 font-black' : 'border-zinc-800 bg-zinc-950/10 text-zinc-300'
                                            }`}>
                                              {hour}
                                            </td>
                                            <td className="px-4 py-2.5">
                                              <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center">
                                                {hourDeps.map((dep, depIdx) => {
                                                  const headText = dep.stopHeadsign || dep.headsign || dep.direction || dep.destination || '';
                                                  const variantCode = headText ? getShortDest(headText) : '';
                                                  const formattedBrig = getFormattedBrigadeString(timetableSelectedLine || '', dep.brigade || '');
                                                  const variantTag = variantCode ? `/${variantCode}` : '';
                                                  const displayText = formattedBrig ? `${dep.minute} (${formattedBrig}${variantTag})` : `${dep.minute}${variantCode ? ` (${variantCode})` : ''}`;
                                                  
                                                  return (
                                                    <button
                                                      key={depIdx}
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        setTimetableSelectedDeparture(dep);
                                                      }}
                                                      className={`text-left select-none text-[11px] font-bold transition-colors cursor-pointer ${
                                                        isLightUi ? 'text-slate-800 hover:text-indigo-600 hover:font-black' : 'text-zinc-300 hover:text-emerald-400 hover:font-bold'
                                                      }`}
                                                    >
                                                      {displayText}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                );
                              })()
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Popup details card overlay inside the stop panel */}
                    <AnimatePresence>
                      {timetableSelectedDeparture && (
                        <div 
                          className="absolute inset-0 bg-transparent z-[1020] flex items-end justify-center p-4 pb-6 pointer-events-auto"
                          onClick={() => setTimetableSelectedDeparture(null)}
                        >
                          <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 15 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 15 }}
                            onClick={(e) => e.stopPropagation()}
                            className={`rounded-xl shadow-2xl border p-4 max-w-[250px] w-full flex flex-col gap-2.5 relative ${
                              isLightUi 
                                ? 'bg-white border-slate-300 text-slate-900 shadow-slate-300/50' 
                                : 'bg-zinc-950 border-zinc-800 text-zinc-100'
                            }`}
                          >
                            {/* Close button */}
                            <button
                              onClick={() => setTimetableSelectedDeparture(null)}
                              className={`absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer ${
                                isLightUi ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                              }`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>

                            <div className="flex flex-col gap-1.5 text-[11px] text-left">
                              <div className="flex items-center gap-1.5">
                                <span className={`font-extrabold ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>{language === 'pl' ? 'Godzina: ' : 'Hour: '}</span>
                                <span className={`font-bold font-mono text-xs ${isLightUi ? 'text-indigo-600 font-extrabold' : 'text-emerald-400'}`}>{timetableSelectedDeparture.departureTime}</span>
                              </div>
                              <div className="flex flex-col gap-0.5">
                                <span className={`font-extrabold ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>{language === 'pl' ? 'Kierunek: ' : 'Direction: '}</span>
                                <span className={`font-semibold truncate text-[11px] ${isLightUi ? 'text-slate-900' : 'text-zinc-100'}`}>
                                  {timetableSelectedDeparture.stopHeadsign || timetableSelectedDeparture.headsign || timetableSelectedDeparture.direction || timetableSelectedDeparture.destination || 'Trasa podstawowa'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className={`font-extrabold ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>{language === 'pl' ? 'Brygada: ' : 'Brigade: '}</span>
                                <span className={`underline decoration-2 font-black font-mono text-xs ${isLightUi ? 'decoration-indigo-500 text-indigo-700' : 'decoration-emerald-500 text-amber-500'}`}>
                                  {getFormattedBrigadeString(timetableSelectedLine || '', timetableSelectedDeparture.brigade || '') || 'N/A'}
                                </span>
                              </div>
                            </div>

                            <button
                              onClick={async () => {
                                setTimetableSelectedDeparture(null);
                                // Show this course on map!
                                await showTimetableCourseOnMap(timetableSelectedDeparture);
                              }}
                              className={`w-full mt-1 flex items-center justify-center gap-2 py-1.5 px-3 border rounded-lg font-black text-xs cursor-pointer shadow-xs transition-all ${
                                isLightUi
                                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50 hover:bg-indigo-100'
                                  : 'border-blue-500/70 text-blue-400 hover:bg-blue-950/20'
                              }`}
                            >
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                                <line x1="9" y1="3" x2="9" y2="18" />
                                <line x1="15" y1="6" x2="15" y2="21" />
                              </svg>
                              {language === 'pl' ? 'Kurs na mapie' : 'Course on map'}
                            </button>
                          </motion.div>
                        </div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Floating solid vehicle bubble (Dymek) */}
      {(() => {
        if (!selectedVehicle) return null;
        if (disableVehiclePopup) return null;
        const currentVehicleData = effectiveVehicles.find(v => v.id === selectedVehicle.id) || selectedVehicle;
        if (!vehiclePixelPos) return null;

        const isOfflineNoGps = Boolean(
          currentVehicleData.isOffline ||
          (currentVehicleData as any).isNoGps ||
          (currentVehicleData as any).isGpsOffline ||
          currentVehicleData.id === 'offline-course' ||
          currentVehicleData.direction === 'Pojazd nie nadaje GPS w tym momencie'
        );
        const isDummy = Boolean(
          currentVehicleData.isDummy ||
          currentVehicleData.isSimulated ||
          String(currentVehicleData.id || '').startsWith('dummy') ||
          String(currentVehicleData.id || '').startsWith('sim_')
        );

        if (isOfflineNoGps && !isDummy) return null;

        const isCurrentOffline = currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline || currentVehicleData.isNoGps || currentVehicleData.isDummy;
        const lineCol = getCustomLineColor(currentVehicleData.lineId) || LINES[currentVehicleData.lineId]?.color || (currentVehicleData.type === 'tram' ? '#F7941F' : '#bd202e');

        const specs = getEnrichedSpecs(currentVehicleData, firebasePhotos, dummyVehicleInfo, vehicleConfigs);

        // Compute dynamic offset to stay perfectly above the marker regardless of zoom
        let offsetY = -10;
        if (zoom < 15) {
          let containerSize = 12;
          if (zoom <= 11) containerSize = 8;
          else if (zoom === 12) containerSize = 10;
          else if (zoom === 13) containerSize = 12;
          else if (zoom === 14) containerSize = 14;
          offsetY = - (containerSize / 2) - 4;
        } else {
          let scale = 1.0;
          if (zoom === 15) scale = 0.82;
          else if (zoom === 16) scale = 0.95;
          else if (zoom === 17) scale = 1.1;
          else if (zoom >= 18) scale = 1.25;
          
          const markerHeight = Math.round(44 * scale);
          offsetY = - Math.round(markerHeight / 2) - 4;
        }

        return (
          <div 
            className="absolute z-[1000] pointer-events-none select-none"
            style={{
              left: `${vehiclePixelPos.x}px`,
              top: `${vehiclePixelPos.y}px`,
              transform: 'translate(-50%, -100%)',
              marginTop: `${offsetY}px`
            }}
          >
            <div className={`border shadow-[0_6px_20px_rgba(0,0,0,0.15)] rounded-xl px-3 py-1.5 min-w-[190px] w-auto max-w-[280px] flex flex-col gap-0.5 pointer-events-auto animate-fade-in-custom relative font-sans ${
              isLightUi 
                ? 'bg-white border-slate-200 text-slate-800' 
                : isMidnightUi
                  ? 'bg-black border-zinc-900 text-zinc-100'
                  : isGrayUi
                    ? 'bg-[#485058] border-slate-650 text-white'
                    : 'bg-slate-950 border-slate-800/80 text-white'
            }`} style={{ fontFamily: 'var(--custom-app-font, inherit)' }}>
              {/* Type, side number (Taborowy) and dynamic delay badge */}
              <div className={`font-bold text-[9px] tracking-wider uppercase flex items-center justify-between gap-3 ${
                isLightUi ? 'text-slate-500' : 'text-slate-400'
              }`}>
                <span>
                  {currentVehicleData.type === 'tram' 
                    ? (language === 'en' ? 'Tram' : language === 'cs' ? 'Tramvaj' : 'Tramwaj') 
                    : (language === 'en' ? 'Bus' : language === 'cs' ? 'Autobus' : 'Autobus')}
                  {showSideNumber && currentVehicleData.sideNumber ? ` #${currentVehicleData.sideNumber}` : ''}
                  {showBrigadeNumber && currentVehicleData.brigade ? ` / B${currentVehicleData.brigade}` : ''}
                </span>
                {isCurrentOffline ? (
                  <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-normal text-white shrink-0 shadow-xs" style={{ backgroundColor: lineCol }}>
                    {language === 'pl' ? 'Rozkład (Offline)' : 'Schedule (Offline)'}
                  </span>
                ) : showDelay && currentVehicleData.delayMinutes !== undefined && currentVehicleData.delayMinutes !== null && (
                  <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-normal text-white shrink-0 ${
                    currentVehicleData.delayMinutes > 0 
                      ? 'bg-rose-600' 
                      : currentVehicleData.delayMinutes < 0 
                        ? 'bg-sky-500' 
                        : 'bg-emerald-600'
                  }`}>
                    {(() => {
                      if (currentVehicleData.delayMinutes > 0) {
                        return language === 'en' 
                          ? `${currentVehicleData.delayMinutes} min delayed` 
                          : language === 'cs'
                            ? `${currentVehicleData.delayMinutes} min zpoždění`
                            : `${currentVehicleData.delayMinutes} min opóźniony`;
                      } else if (currentVehicleData.delayMinutes < 0) {
                        const absMins = Math.abs(currentVehicleData.delayMinutes);
                        return language === 'en' 
                          ? `${absMins} min ahead` 
                          : language === 'cs'
                            ? `${absMins} min napřed`
                            : `${absMins} min przed czasem`;
                      } else {
                        return language === 'en' ? 'On time' : language === 'cs' ? 'Včas' : 'O czasie';
                      }
                    })()}
                  </span>
                )}
              </div>
              
              {/* Brand & Model from vehicle database */}
              <div className={`font-bold text-xs tracking-wide leading-tight mt-0.5 ${
                isLightUi ? 'text-slate-900' : 'text-white'
              }`}>
                {formatVehicleBrandModel(specs.brand, specs.model)}
              </div>
              
              {/* Speed (calculated via coordinates delta) */}
              <div className={`flex items-center gap-1.5 text-[11px] mt-1 font-medium ${
                isLightUi ? 'text-slate-600' : 'text-slate-300'
              }`}>
                <Compass className={`h-2.5 w-2.5 animate-spin-slow ${isLightUi ? 'text-amber-600' : 'text-amber-500'}`} />
                <span>{language === 'en' ? 'Speed:' : language === 'cs' ? 'Rychlost:' : 'Prędkość:'}</span>
                <span className={`font-mono font-bold ${isLightUi ? 'text-amber-600' : 'text-amber-400'}`}>
                  {currentVehicleData.speed} km/h
                </span>
              </div>

              {/* GPS telemetry age counter */}
              <div className={`text-[9px] mt-1 font-medium ${isLightUi ? 'text-slate-400' : 'text-slate-500'}`}>
                <GpsAgeText lastUpdate={lastVehicleUpdateTimesRef.current[currentVehicleData.id] || Date.now()} />
              </div>

              {/* Little triangle caret pointing downwards */}
              <div className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 border-r border-b ${
                isLightUi 
                  ? 'bg-white border-slate-200' 
                  : 'bg-slate-950/80 border-slate-800/80'
              }`} />
            </div>
          </div>
        );
      })()}

      {/* Bottom sliding vehicle status timeline card */}
      {(() => {
        if (!selectedVehicle) return null;
        const currentVehicleData = effectiveVehicles.find(v => v.id === selectedVehicle.id) || selectedVehicle;
        const line = LINES[currentVehicleData.lineId];
        const isPragueVehicle = selectedCity === 'Praha' || 
          selectedCity === 'Roma' ||
          selectedCity === 'Milano' ||
          selectedCity === 'Ostrawa' ||
          selectedCity === 'Wiedeń' ||
          currentVehicleData?.cityName === 'Praha' || 
          currentVehicleData?.cityName === 'Roma' || 
          currentVehicleData?.cityName === 'Milano' || 
          currentVehicleData?.cityName === 'Ostrawa' || 
          currentVehicleData?.cityName === 'Wiedeń' || 
          currentVehicleData?.cityName === 'Wien' || 
          currentVehicleData?.companyCode === 'PID' || 
          currentVehicleData?.companyCode === 'WL' || 
          currentVehicleData?.regionId === 'prague' || 
          currentVehicleData?.regionId === 'rome' || 
          currentVehicleData?.regionId === 'milano' || 
          currentVehicleData?.regionId === 'ostrava' || 
          currentVehicleData?.regionId === 'vienna' || 
          String(currentVehicleData?.id || '').startsWith('PRG_') ||
          String(currentVehicleData?.id || '').startsWith('RM_') ||
          String(currentVehicleData?.id || '').startsWith('ROM_') ||
          String(currentVehicleData?.id || '').startsWith('ROME_') ||
          String(currentVehicleData?.id || '').startsWith('MIL_') ||
          String(currentVehicleData?.id || '').startsWith('MILANO_') ||
          String(currentVehicleData?.id || '').startsWith('OST_') ||
          String(currentVehicleData?.id || '').startsWith('OSTRAVA_') ||
          String(currentVehicleData?.id || '').startsWith('WIEN_') ||
          String(currentVehicleData?.id || '').startsWith('VIENNA_') ||
          String(currentVehicleData?.lineId || '').toUpperCase().startsWith('PID_');
        
        const isLt2026 = currentVehicleData ? (
          (historicVehicles || []).some((assignment: any) => {
            const vLine = String(currentVehicleData.lineId).trim().toLowerCase();
            const vBrig = String(currentVehicleData.brigade).trim().toLowerCase();
            const targetLine = String(assignment.line || '').trim().toLowerCase();
            const targetBrig = String(assignment.brigade || '').trim().toLowerCase();
            return vLine === targetLine && vBrig === targetBrig;
          })
        ) : false;
        
        // Resolve a robust direction name using vehicle direction or active brigade course schedule
        let resolvedDirection = getVehicleDirectionName(currentVehicleData, language);
        if (resolvedDirection === 'Nieznany' || resolvedDirection === 'Neznámý' || resolvedDirection === 'Unknown') {
          if (selectedCourse && (selectedCourse.headsign || selectedCourse.endStop)) {
            resolvedDirection = cleanDestinationName(selectedCourse.headsign || selectedCourse.endStop);
          } else if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
            const last = selectedCourse.stops[selectedCourse.stops.length - 1];
            if (last) {
              const stopName = typeof last === 'string' ? last : last.name;
              if (stopName) resolvedDirection = cleanDestinationName(stopName);
            }
          }
        }

        // Strip start-stop duplication
        const startStopName = selectedCourse?.startStop || line?.origin || '';
        if (startStopName && resolvedDirection) {
          resolvedDirection = stripDuplicatedOrigin(startStopName, resolvedDirection);
        }

        // Correctly extract line stops using the active trip or line definition
        let stopsList = [];
        let usedTripStops = false;

        if (isPragueVehicle) {
          const cleanPragueLine = String(currentVehicleData.lineId || '').replace(/^PID_/i, '').replace(/^L/, '');
          const pragueTrip = currentVehicleData.tripId || '';
          const pragueDir = currentVehicleData.direction || '';
          const pragueCacheKey = `${cleanPragueLine}_${pragueTrip}_${pragueDir}`;

          const pragueStopsSource = (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0)
            ? selectedCourse.stops
            : (activePragueRouteStops && activePragueRouteStops.length > 0)
              ? activePragueRouteStops
              : (
                  GLOBAL_PRAGUE_COURSE_CACHE.get(pragueCacheKey)?.stops ||
                  GLOBAL_PRAGUE_COURSE_CACHE.get(cleanPragueLine)?.stops ||
                  null
                );

          if (pragueStopsSource && pragueStopsSource.length > 0) {
            stopsList = pragueStopsSource.map((s: any, idx: number) => ({
              id: s.id || s.stopId || `prg_st_${idx}`,
              name: s.name || s.stopName || `Przystanek ${idx + 1}`,
              lat: s.lat,
              lng: s.lng,
              stopCode: s.stopCode || s.platformCode || '',
              departureTime: s.departureTime || s.arrivalTime || '',
              arrivalTime: s.arrivalTime || s.departureTime || '',
              platform: s.platform || s.platformCode || '',
              track: s.track || '',
              onDemand: s.onDemand === 1 || s.onDemand === '1' || s.onDemand === true || s.isRequest === true,
              stopDirection: s.stopDirection,
              zone: s.zone || s.zoneId || 'P'
            })).filter((s: any) => s && s.lat && s.lng && !hiddenStops.includes(String(s.id).trim()));
            usedTripStops = true;
          }
        } else if (selectedCourse && selectedCourse.stops && selectedCourse.stops.length > 0) {
          stopsList = selectedCourse.stops.map((s: any) => {
            const realStop = (getStopObject(s.id, stops, customStops) || {}) as any;
            return {
              id: s.id,
              name: s.name,
              lat: s.lat,
              lng: s.lng,
              stopCode: s.stopCode || realStop.stopCode || '',
              departureTime: s.departureTime,
              arrivalTime: s.arrivalTime,
              platform: s.platform || realStop.platform,
              track: s.track || realStop.track,
              onDemand: s.onDemand === 1 || s.onDemand === '1' || s.onDemand === true || realStop.onDemand === true,
              stopDirection: s.stopDirection !== undefined ? s.stopDirection : realStop.stopDirection
            };
          }).filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
          usedTripStops = true;
        } else {
          let lineStops = line?.stops || [];
          if (line) {
            const targetRouteId = String(currentVehicleData.lineId);
            let targetTripId = currentVehicleData.tripId ? String(currentVehicleData.tripId) : null;
            
            const vehicleDirName = resolvedDirection.toLowerCase().trim();
            if ((!targetTripId || !line.tripStops?.[targetTripId]) && line.tripHeadsigns && vehicleDirName) {
              const foundId = Object.keys(line.tripHeadsigns).find(tId => {
                const h = line.tripHeadsigns![tId].toLowerCase().trim();
                return h.includes(vehicleDirName) || vehicleDirName.includes(h);
              });
              if (foundId) {
                targetTripId = foundId;
              }
            }
            
            if (targetTripId && line.tripStops?.[targetTripId]) {
              lineStops = line.tripStops[targetTripId];
              usedTripStops = true;
            }
          }
          stopsList = lineStops.map(id => getStopObject(id, stops, customStops)).filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
        }

        if (stopsList.length === 0) {
          const matchCustomRoute = Object.values(customRoutes || {}).find(r => 
            r && r.lineId && (
              r.lineId.toUpperCase() === String(currentVehicleData.lineId || '').toUpperCase() ||
              r.id === currentVehicleData.lineId ||
              r.lineId.toUpperCase() === String(currentVehicleData.brigade || '').toUpperCase()
            )
          );
          if (matchCustomRoute) {
            const isReturnTrip = Boolean(
              currentVehicleData && (
                String(currentVehicleData.direction) === '1' ||
                (currentVehicleData as any).isReturnDir === true ||
                String((currentVehicleData as any).isReturnDir) === 'true' ||
                (currentVehicleData as any).directionB === true ||
                String((currentVehicleData as any).directionB) === '1' ||
                String((currentVehicleData as any).directionB) === 'true' ||
                (currentVehicleData.tripId && String(currentVehicleData.tripId).toLowerCase().includes('return')) ||
                (currentVehicleData.tripId && String(currentVehicleData.tripId).toLowerCase().includes('_b'))
              )
            );
            const targetStopIds = (isReturnTrip && matchCustomRoute.returnStopIds && matchCustomRoute.returnStopIds.length > 0)
              ? matchCustomRoute.returnStopIds
              : ((matchCustomRoute.stopIds && matchCustomRoute.stopIds.length > 0) ? matchCustomRoute.stopIds : matchCustomRoute.returnStopIds || []);

            if (targetStopIds.length > 0) {
              stopsList = targetStopIds
                .map((id: string) => getStopObject(id, stops, customStops))
                .filter((s: any) => s && s.lat && s.lng)
                .map((s: any) => ({
                  id: s.id,
                  name: s.name,
                  lat: s.lat,
                  lng: s.lng,
                  stopCode: s.stopCode || '10',
                  onDemand: s.onDemand === true || s.onDemand === 1 || s.onDemand === '1'
                }));
              usedTripStops = true;
            }
          } else {
            const lineUpper = String(currentVehicleData.lineId || '').toUpperCase();
            const matchedCustomStops = Object.values(customStops || {}).filter(st => 
              st && st.lines && st.lines.some((l: string) => l.toUpperCase() === lineUpper)
            );
            if (matchedCustomStops.length > 0) {
              stopsList = matchedCustomStops.map(s => ({
                id: s.id,
                name: s.name,
                lat: s.lat,
                lng: s.lng,
                stopCode: s.stopCode || '10',
                onDemand: s.onDemand === true
              }));
              usedTripStops = true;
            }
          }
        }

        // Smart, robust direction checking based on actual headsign/destination match (for fallback non-trip routes)
        if (stopsList.length > 0) {
          let shouldReverseStops = false;
          const cleanSemantic = (s: string) => (s || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\b(dworzec|stacja|petla|przystanek|ostrava|opava|havirov|karvina|nadrazi|zastavka|namesti|tocna|terminal|sidliste|bahnhof|stazione|fermata)\b/gi, ' ')
            .replace(/[^a-z0-9]/g, '')
            .trim();

          const dirClean = cleanSemantic(resolvedDirection);
          const originClean = cleanSemantic(line?.origin || '');
          const destClean = cleanSemantic(line?.destination || '');
          const firstStopClean = cleanSemantic(stopsList[0]?.name || '');
          const lastStopClean = cleanSemantic(stopsList[stopsList.length - 1]?.name || '');

          // 1. If destination/last stop already matches current vehicle direction -> keep current order (forward)
          if (dirClean && lastStopClean && (dirClean.includes(lastStopClean) || lastStopClean.includes(dirClean))) {
            shouldReverseStops = false;
          } else if (dirClean && destClean && (dirClean.includes(destClean) || destClean.includes(dirClean))) {
            shouldReverseStops = false;
          // 2. If origin/first stop matches current direction instead -> reverse to end at destination
          } else if (dirClean && firstStopClean && (dirClean.includes(firstStopClean) || firstStopClean.includes(dirClean))) {
            shouldReverseStops = true;
          } else if (dirClean && originClean && (dirClean.includes(originClean) || originClean.includes(dirClean))) {
            shouldReverseStops = true;
          // 3. Fallback to movingForward flag from telemetry
          } else if (!usedTripStops) {
            shouldReverseStops = currentVehicleData.movingForward === false;
          }

          if (shouldReverseStops) {
            stopsList = stopsList.slice().reverse();
          }
        }

        // Rename depot stops individually without breaking subsequent public stops
        stopsList = stopsList.map((stop: any) => {
          const isTargetStop = stop.id === '14803' || 
                               stop.id === '14804' || 
                               stop.id === '292' || 
                               stop.id === '14460' || 
                               stop.id === '14983' || 
                               String(stop.name).toUpperCase().includes('ZAJEZDNIA');
          if (isTargetStop) {
            return { ...stop, name: 'Niedostępny dla podróżnych' };
          }
          return stop;
        });

        // Calculate closest stop index using smart departure tracking
        let closestIndex = 0;
        let minDistance = 0;
        
        if (stopsList.length > 0) {
          closestIndex = getApproachingStopIndex(currentVehicleData.lat, currentVehicleData.lng, stopsList, currentVehicleData.delayMinutes);
          minDistance = calculateDistance(currentVehicleData.lat, currentVehicleData.lng, stopsList[closestIndex].lat, stopsList[closestIndex].lng);
        }

        // Calculate segment interpolation to find out where the vehicle is between stops
        let activeSegmentIndex = -1;
        let activeSegmentProgress = 0; // 0 to 1
        
        if (stopsList.length > 1) {
          let minSegmentDistance = Infinity;
          for (let i = 0; i < stopsList.length - 1; i++) {
            const A = stopsList[i];
            const B = stopsList[i + 1];
            
            const abLat = B.lat - A.lat;
            const abLng = B.lng - A.lng;
            const apLat = currentVehicleData.lat - A.lat;
            const apLng = currentVehicleData.lng - A.lng;
            
            const abLenSq = abLat * abLat + abLng * abLng;
            let t = 0;
            if (abLenSq > 0) {
              t = (apLat * abLat + apLng * abLng) / abLenSq;
              t = Math.max(0, Math.min(1, t));
            }
            
            const projLat = A.lat + t * abLat;
            const projLng = A.lng + t * abLng;
            const d = calculateDistance(currentVehicleData.lat, currentVehicleData.lng, projLat, projLng);
            if (d < minSegmentDistance) {
              minSegmentDistance = d;
              activeSegmentIndex = i;
              activeSegmentProgress = t;
            }
          }
        }

        const tramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_tram_color=([^;]+)/) : null;
        const defaultTramColor = '#F7941F';
        const customTram = customTramColor || (tramMatch ? decodeURIComponent(tramMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_tram_color')) || defaultTramColor);

        const nightMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_night_color=([^;]+)/) : null;
        const customNight = customNightColor || (nightMatch ? decodeURIComponent(nightMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_night_color')) || '#000000');

        const busMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_bus_color=([^;]+)/) : null;
        const defaultBusColor = '#bd202e';
        const customBus = customBusColor || (busMatch ? decodeURIComponent(busMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_bus_color')) || defaultBusColor);

        const selectedVehicleConfig = getVehicleConfig(currentVehicleData?.sideNumber, vehicleConfigs);
        const selectedCustomColor = selectedVehicleConfig?.color;

        const vehicleDefaultColor = (currentVehicleData as any).customColor || selectedCustomColor || (isNightLine(currentVehicleData.lineId)
          ? customNight
          : (getCustomLineColor(currentVehicleData.lineId) || line?.color || (currentVehicleData.type === 'tram' ? customTram : (currentVehicleData.type === 'train' ? '#10b981' : customBus))));

        const isVehicleOffRoute = Boolean(
          ((currentVehicleData as any).isOffRoute ||
          (currentVehicleData as any).statusState === 'zjazd' ||
          (currentVehicleData as any).statusState === 'off_route' ||
          (stopsList.length === 0 && !isPragueVehicle && !loadingBrigadeSchedule && !isRouteLoading) ||
          currentVehicleData.direction === 'Brak trasy' ||
          currentVehicleData.direction === 'Zjazd do zajezdni') &&
          !currentVehicleData.isDummy
        );

        const lineCol = (isVehicleOffRoute && (useDelayColorForEverything || useDelayColorForPanel || colorMarkersByDelay))
          ? '#64748b'
          : ((useDelayColorForEverything || useDelayColorForPanel || colorMarkersByDelay)
            ? getDelayColorHex(currentVehicleData.delayMinutes, true, invertedPunctuality) 
            : vehicleDefaultColor);

        const getEstimatedTimeStr = (origIdx: number, closestIdx: number, vData: any): string => {
          const now = getLocalTime();
          const diffIndex = origIdx - closestIdx;
          const baseOffsetMs = diffIndex * 90 * 1000;
          const schedTime = new Date(now.getTime() + baseOffsetMs - (vData.delayMinutes || 0) * 60 * 1000);
          const actualTime = new Date(now.getTime() + baseOffsetMs);
          const schedHH = String(schedTime.getHours()).padStart(2, '0');
          const schedMM = String(schedTime.getMinutes()).padStart(2, '0');
          const actualHH = String(actualTime.getHours()).padStart(2, '0');
          const actualMM = String(actualTime.getMinutes()).padStart(2, '0');
          
          if (vData.delayMinutes >= 2) {
            return `${schedHH}:${schedMM} ${actualHH}:${actualMM}`;
          }
          return `${actualHH}:${actualMM}`;
        };

        return (
          <div 
            className="absolute bottom-0 left-0 w-full md:left-1/2 md:-translate-x-1/2 md:w-[calc(100%-32px)] md:max-w-[600px] md:bottom-0 z-[1001] px-0 flex flex-col gap-0 pointer-events-none select-none transition-all duration-300"
            style={{ 
              fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
              filter: `drop-shadow(0 -8px 16px ${lineCol}45) drop-shadow(0 -4px 6px ${lineCol}20)`
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Beautiful, eye-catching 3-second notification alert banner floating directly above the selected vehicle panel */}
            <AnimatePresence>
              {showMessage && activeMessage && (
                <motion.div
                  initial={{ opacity: 0, y: 15, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="w-[calc(100%-32px)] mx-4 mb-2 p-3 rounded-xl shadow-xl flex items-center gap-3 border pointer-events-auto z-[1005]"
                  style={{
                    backgroundColor: isLightUi ? 'rgba(255, 255, 255, 0.95)' : 'rgba(15, 23, 42, 0.95)',
                    borderColor: lineCol || '#3b82f6',
                    backdropFilter: 'blur(8px)',
                    boxShadow: `0 8px 30px ${lineCol}30, 0 4px 10px rgba(0, 0, 0, 0.1)`,
                  }}
                >
                  <div 
                    className="p-1.5 rounded-lg text-white"
                    style={{ backgroundColor: lineCol || '#3b82f6' }}
                  >
                    <BellRing className="h-4 w-4 animate-bounce" />
                  </div>
                  <div className="flex-1 text-left">
                    <span className={`text-[11px] font-black uppercase tracking-wider block opacity-75 ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                      {language === 'pl' ? 'Komunikat pojazdu' : 'Vehicle announcement'}
                    </span>
                    <p className={`text-[13px] font-bold ${isLightUi ? 'text-slate-800' : 'text-white'}`}>
                      {activeMessage}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {vehicleNoDataError && (
                <motion.div
                  initial={{ opacity: 0, y: 15, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="w-[calc(100%-32px)] mx-4 mb-2 p-3.5 rounded-xl shadow-xl flex items-center gap-3 border pointer-events-auto z-[1005]"
                  style={{
                    backgroundColor: isLightUi ? 'rgba(254, 242, 242, 0.96)' : 'rgba(28, 15, 15, 0.96)',
                    borderColor: '#f43f5e',
                    backdropFilter: 'blur(12px)',
                    boxShadow: '0 10px 25px rgba(244, 63, 94, 0.15)',
                  }}
                >
                  <div className="p-2 rounded-lg bg-rose-500/10 text-rose-500 shrink-0">
                    <svg className="h-4.5 w-4.5 animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                  </div>
                  <div className="flex-1 text-left min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider block text-rose-500 opacity-90 leading-tight">
                      {language === 'pl' ? 'Specyfikacja techniczna' : 'Technical Specifications'}
                    </span>
                    <p className={`text-[12.5px] font-bold truncate leading-tight ${isLightUi ? 'text-slate-800' : 'text-slate-100'}`}>
                      {language === 'pl' ? 'Pojazd nie posiada danych' : 'Vehicle has no data'}
                    </p>
                  </div>
                  <button 
                    onClick={() => setVehicleNoDataError(false)}
                    className={`p-1 rounded-lg shrink-0 ${isLightUi ? 'text-slate-400 hover:text-slate-600' : 'text-slate-500 hover:text-slate-300'}`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 1. VEHICLE HEADER PANEL (600px wide, 59px high) */}
            <div 
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onClick={(e) => e.stopPropagation()}
              style={{ touchAction: 'none' }}
              className={`w-full h-[59px] ${
                currentVehicleData.type === 'train' || currentVehicleData.carrier === 'ČD' || currentVehicleData.carrier === 'ÖBB'
                  ? 'md:rounded-t-xl rounded-b-none'
                  : 'md:rounded-t-[20px] rounded-b-none'
              } shadow-lg flex items-center justify-between px-2 sm:px-4 border-t border-x border-b pointer-events-auto relative z-30 pt-2 cursor-grab active:cursor-grabbing touch-none ${
                isDraggingState ? 'transition-none' : 'transition-all duration-300'
              } ${
                (currentVehicleData.type === 'train' || currentVehicleData.carrier === 'ČD' || currentVehicleData.carrier === 'ÖBB')
                  ? (isLightUi 
                      ? 'bg-white border-slate-250 border-b-slate-200 text-slate-800' 
                      : 'bg-zinc-900 border-zinc-750 border-b-zinc-800 text-white')
                  : isLt2026
                    ? 'bg-gradient-to-r from-[#4a240e] to-[#3a1c0b] border-[#5c2d13] border-b-[#3a1c0b] text-amber-150'
                    : isLightUi 
                      ? 'bg-white border-slate-200 border-b-slate-100 text-slate-800' 
                      : isMidnightUi
                        ? 'bg-black border-zinc-900 border-b-zinc-900 text-zinc-100'
                        : isGrayUi
                          ? 'bg-[#485058] border-slate-650 border-b-slate-600 text-white'
                          : 'bg-slate-900 border-slate-800/80 border-b-slate-800/50 text-white'
              }`}
            >
              {/* Grab handle for a premium connected bottom sheet feel */}
              <div className={`absolute top-1.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full pointer-events-none ${
                isLt2026 ? 'bg-amber-800/45' : 'bg-slate-300 dark:bg-zinc-750'
              }`} />
              <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
                {/* Back button if in brigade, course_stops, or timetable subpage */}
                {(vehicleSubPage === 'info' || vehicleSubPage === 'brigade' || vehicleSubPage === 'course_stops' || vehicleSubPage === 'timetable' || (vehicleSubPage === 'route' && isManualCourseSelected)) && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      lastClosePanelTimeRef.current = Date.now();
                      if (vehicleSubPage === 'course_stops') {
                        if (stopBeforeCourseRef.current) {
                          setSelectedCourse(null);
                          setIsManualCourseSelected(false);
                          setSelectedVehicle(null);
                          onSelectVehicleId?.(null);
                          onSelectStop?.(stopBeforeCourseRef.current);
                          stopBeforeCourseRef.current = null;
                        } else {
                          if (rawSelectedCourse) {
                            scrollTargetTripIdRef.current = rawSelectedCourse.tripId;
                          }
                          isNavigatingBackRef.current = true;
                          setVehicleSubPage('brigade');
                          setIsManualCourseSelected(false);
                        }
                      } else if (isManualCourseSelected) {
                        if (vehicleSubPage === 'route') {
                          setSelectedCourse(null);
                          setIsManualCourseSelected(false);
                          setSelectedVehicle(null);
                          onSelectVehicleId?.(null);
                          if (stopBeforeCourseRef.current) {
                            onSelectStop?.(stopBeforeCourseRef.current);
                            stopBeforeCourseRef.current = null;
                          }
                        } else {
                          setVehicleSubPage('route');
                        }
                      } else {
                        setVehicleSubPage('route');
                      }
                    }}
                    className={`p-1 sm:p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      isLt2026
                        ? 'bg-amber-950/45 hover:bg-amber-900/40 text-amber-200 border border-amber-800/55'
                        : isLightUi 
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' 
                          : 'bg-zinc-850 hover:bg-zinc-800 text-slate-300 border border-zinc-800'
                    }`}
                    title={language === 'pl' ? 'Wróć' : 'Back'}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}

                {/* Header elements: train redesign vs default for other vehicles */}
                {(() => {
                  const rawLineVal = line?.name || currentVehicleData.lineId;
                  const cleanBrig = currentVehicleData.brigade ? String(currentVehicleData.brigade).replace(/^B/i, '') : '';
                  const hasNoLine = !rawLineVal || rawLineVal === '-' || rawLineVal === 'Brak linii' || rawLineVal === '?';
                  const lineVal = hasNoLine ? (language === 'pl' ? 'Brak kursu' : 'No service') : rawLineVal;
                  const brigStr = cleanBrig ? `/${cleanBrig}` : '';

                  if (currentVehicleData.type === 'train' || currentVehicleData.carrier === 'ČD' || currentVehicleData.carrier === 'ÖBB') {
                    return (
                      <div className="flex items-center gap-2 flex-1 min-w-0 text-left">
                        <div className="bg-[#655d13] text-[#fef08a] px-2.5 py-1 rounded-lg font-black text-xs sm:text-sm flex items-center gap-1.5 border border-[#8a7f20]/50 shadow-sm shrink-0">
                          <span className="text-[12px] font-mono font-black tracking-tight leading-none">•••</span>
                          <span>{lineVal} / {currentVehicleData.sideNumber || '—'}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <AutoMarqueeText
                            text={resolvedDirection}
                            className={`text-[15px] sm:text-[17px] font-bold tracking-tight truncate ml-1 ${
                              isLightUi ? 'text-slate-900' : 'text-white'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  }

                  return (
                    <>
                      {/* Circular red/green background badge with train/tram/bus icon */}
                      <div 
                        className="w-8.5 h-8.5 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ backgroundColor: lineCol }}
                      >
                        {(currentVehicleData.type as string) === 'train' || currentVehicleData.carrier === 'ČD' || currentVehicleData.carrier === 'ÖBB' ? (
                          <svg className="h-4.5 w-4.5 sm:h-5.5 sm:w-5.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" />
                          </svg>
                        ) : currentVehicleData.type === 'tram' ? (
                          <svg className="h-4.5 w-4.5 sm:h-5.5 sm:w-5.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                            <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                          </svg>
                        ) : (
                          <i className="fa-solid fa-bus-simple text-[15px] sm:text-[18px] text-white"></i>
                        )}
                      </div>

                      {hasNoLine && !cleanBrig ? null : (
                        <div 
                          className="px-2 sm:px-2.5 py-1 text-white rounded-lg flex items-center gap-1 shrink-0 shadow-sm font-semibold"
                          style={{ backgroundColor: hasNoLine ? '#6b7280' : lineCol }}
                        >
                          <span className="text-[13px] sm:text-[14px] font-bold">
                            {lineVal}{brigStr}
                          </span>
                        </div>
                      )}

                      {/* Direction Name */}
                      <div className="flex flex-col flex-1 min-w-0 text-left overflow-hidden">
                        <AutoMarqueeText
                          text={resolvedDirection}
                          className={`text-[14px] sm:text-[16px] md:text-[17px] font-semibold tracking-tight ml-0.5 ${
                            isLt2026
                              ? 'text-amber-100'
                              : isLightUi ? 'text-slate-900' : 'text-slate-100'
                          }`}
                        />
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Action and Close Buttons */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative ml-1 sm:ml-0">
                {/* Tracking/Follow Crosshair button */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    const newFollowing = !isFollowing;
                    setFollowing(newFollowing);
                    if (newFollowing) {
                      const currentVehicleData = effectiveVehicles.find(v => v.id === selectedVehicle.id) || selectedVehicle;
                      if (currentVehicleData && mapRef.current) {
                        const offsetCoords = getOffsetLatLng(currentVehicleData.lat, currentVehicleData.lng, panelHeight / 2);
                        safeFlyTo(offsetCoords, Math.max(mapRef.current.getZoom(), 16), { duration: 1.2 });
                      }
                    }
                  }}
                  style={isFollowing ? { 
                    backgroundColor: lineCol, 
                    borderColor: lineCol, 
                    color: '#ffffff',
                    boxShadow: `0 0 12px ${lineCol}80`
                  } : {}}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border ${
                    isFollowing 
                      ? '' 
                      : isLt2026
                        ? 'bg-amber-950/45 hover:bg-amber-900/40 text-amber-400 border-amber-800/55'
                        : isLightUi 
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-400 border-slate-200/80 hover:text-slate-650' 
                          : 'bg-zinc-800 hover:bg-zinc-700 text-slate-500 border-zinc-750 hover:text-slate-300'
                  }`}
                  title={language === 'pl' ? (isFollowing ? 'Przestań śledzić' : 'Śledź pojazd') : (isFollowing ? 'Stop following' : 'Follow vehicle')}
                >
                  <div className="relative flex items-center justify-center w-4.5 h-4.5 sm:w-5 sm:h-5">
                    <Crosshair className={`h-4 w-4 sm:h-4.5 sm:w-4.5 transition-all duration-300 ${isFollowing ? 'animate-pulse scale-110' : 'scale-100'}`} />
                    <div 
                      className={`absolute w-[125%] h-[2px] bg-rose-500 rounded-full shadow-sm transition-all duration-300 ${
                        !isFollowing ? 'scale-100 opacity-100 rotate-45' : 'scale-0 opacity-0 rotate-0'
                      }`}
                    />
                  </div>
                </button>

                {/* Triple dots action button */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    lastClosePanelTimeRef.current = Date.now();
                    setActiveVehicleMenu(!activeVehicleMenu);
                  }}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border ${
                    activeVehicleMenu 
                      ? (isLt2026 ? 'bg-amber-700 text-white border-amber-600' : isLightUi ? 'bg-slate-300 text-slate-900 border-slate-300' : 'bg-indigo-600 text-white') 
                      : isLt2026
                        ? 'bg-amber-950/45 hover:bg-amber-900/40 text-amber-200 border-amber-800/55'
                        : isLightUi 
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent' 
                          : 'bg-zinc-800 hover:bg-zinc-700 text-slate-300 border-transparent'
                  }`}
                  title={language === 'pl' ? 'Menu akcji' : 'Action menu'}
                >
                  <MoreVertical className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                </button>

                {/* Close button */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    lastClosePanelTimeRef.current = Date.now();
                    setSelectedVehicle(null);
                    onSelectVehicleId?.(null);
                    if (isManualCourseSelected) {
                      setIsManualCourseSelected(false);
                      setSelectedCourse(null);
                      if (stopBeforeCourseRef.current) {
                        onSelectStop?.(stopBeforeCourseRef.current);
                        stopBeforeCourseRef.current = null;
                      }
                    }
                  }}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border ${
                    isLt2026
                      ? 'bg-amber-950/45 hover:bg-amber-900/40 text-amber-200 border-amber-800/55 hover:text-rose-400'
                      : isLightUi 
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-rose-500 border-transparent' 
                        : 'bg-zinc-800 hover:bg-zinc-700 text-slate-300 hover:text-rose-400 border-transparent'
                  }`}
                >
                  <X className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                </button>

                {/* Dropdown Menu */}
                {activeVehicleMenu && (
                  <div 
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute right-0 top-11 border rounded-2xl p-1.5 w-56 shadow-2xl flex flex-col gap-0.5 z-[1002] animate-fade-in-custom pointer-events-auto ${
                    isLt2026
                      ? 'bg-[#3a1c0b] border-amber-800 text-amber-100'
                      : isLightUi 
                        ? 'bg-white border-slate-200 text-slate-800' 
                        : isMidnightUi
                          ? 'bg-black border-zinc-900 text-zinc-100'
                          : isGrayUi
                            ? 'bg-[#485058] border-slate-650 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-200'
                  }`}>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        lastClosePanelTimeRef.current = Date.now();
                        const targetVehId = currentVehicleData.id || currentVehicleData.sideNumber || '';
                        const url = `${window.location.origin}${window.location.pathname}?vehicle=${encodeURIComponent(targetVehId)}`;
                        const vehicleColor = lineCol || '#4f46e5';
                        navigator.clipboard.writeText(url).then(() => {
                          setShareToast({
                            visible: true,
                            message: language === 'pl' ? `Pomyślnie skopiowano link do pojazdu linii ${currentVehicleData.lineId || ''}!` : `Successfully copied link for line ${currentVehicleData.lineId || ''}!`,
                            success: true,
                            color: vehicleColor
                          });
                          setTimeout(() => setShareToast(null), 3500);
                        }).catch(err => {
                          console.error("Failed to copy link:", err);
                          setShareToast({
                            visible: true,
                            message: language === 'pl' ? 'Nieudane kopiowanie linku!' : 'Failed to copy link!',
                            success: false,
                            color: '#ef4444'
                          });
                          setTimeout(() => setShareToast(null), 3500);
                        });
                        setActiveVehicleMenu(false);
                      }}
                      className={`flex items-center gap-2.5 px-3 py-2 text-left text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        isLt2026
                          ? 'text-amber-200 hover:bg-[#4a240e] hover:text-white'
                          : isLightUi 
                            ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900' 
                            : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Share2 className="h-3.5 w-3.5 text-indigo-400" />
                      <span>{language === 'pl' ? 'Udostępnij pojazd' : 'Share vehicle'}</span>
                    </button>

                    {!isPragueVehicle && (
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          lastClosePanelTimeRef.current = Date.now();
                          setVehicleSubPage('brigade');
                          setActiveVehicleMenu(false);
                        }}
                        className={`flex items-center gap-2.5 px-3 py-2 text-left text-xs font-bold rounded-xl transition-all cursor-pointer ${
                          isLt2026
                            ? 'text-amber-200 hover:bg-[#4a240e] hover:text-white'
                            : isLightUi 
                              ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900' 
                              : 'text-slate-200 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{language === 'pl' ? 'Rozkład brygady' : 'Brigade timetable'}</span>
                      </button>
                    )}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        lastClosePanelTimeRef.current = Date.now();
                        if (!selectedVehicle) {
                          setVehicleNoDataError(true);
                          setActiveVehicleMenu(false);
                          setVehicleSubPage('route');
                          return;
                        }
                        const enriched = getEnrichedSpecs(selectedVehicle, firebasePhotos, dummyVehicleInfo, vehicleConfigs);
                        const hasData = Boolean(
                          selectedVehicle.isDummy ||
                          (selectedVehicle as any).brand ||
                          (selectedVehicle as any).model ||
                          (enriched && enriched.brand && enriched.brand !== 'N/A') ||
                          (enriched && enriched.model && enriched.model !== 'N/A') ||
                          (enriched && (enriched.photo || (enriched.photos && enriched.photos.length > 0) || enriched.trivia || enriched.description))
                        );

                        if (!hasData) {
                          setVehicleNoDataError(true);
                          setActiveVehicleMenu(false);
                          setVehicleSubPage('route');
                        } else {
                          setVehicleSubPage('info');
                          setActiveVehicleMenu(false);
                        }
                      }}
                      className={`flex items-center gap-2.5 px-3 py-2 text-left text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        isLt2026
                          ? 'text-amber-200 hover:bg-[#4a240e] hover:text-white'
                          : isLightUi 
                            ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900' 
                            : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Info className="h-3.5 w-3.5 text-sky-400" />
                      <span>{language === 'pl' ? 'Informacje o pojeździe' : 'Vehicle info'}</span>
                    </button>
                     <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        lastClosePanelTimeRef.current = Date.now();
                        if (selectedVehicle) {
                          setFavoriteTargetModal({
                            isOpen: true,
                            vehicle: selectedVehicle
                          });
                        }
                        setActiveVehicleMenu(false);
                      }}
                      className={`flex items-center gap-2.5 px-3 py-2 text-left text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        isLt2026
                          ? 'text-amber-200 hover:bg-[#4a240e] hover:text-white'
                          : isLightUi 
                            ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900' 
                            : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 text-amber-400 ${(selectedVehicle && favoriteVehicles.includes(selectedVehicle.sideNumber)) ? 'fill-current' : ''}`} />
                      <span>
                        {(selectedVehicle && favoriteVehicles.includes(selectedVehicle.sideNumber))
                          ? (language === 'pl' ? 'Usuń z ulubionych' : 'Remove from favorites') 
                          : (language === 'pl' ? 'Dodaj do ulubionych' : 'Add to favorites')}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 2. ROUTE / STOPS PANEL (600px wide, dynamic height based on panelHeight) */}
            <div 
              style={{ 
                height: `${panelHeight - 59}px`
              }}
              className={`w-full -mt-[1px] rounded-b-none rounded-t-none shadow-lg border-x border-t-0 border-b-0 pt-3 pb-0 px-0 flex flex-col pointer-events-auto overflow-hidden relative ${
                isDraggingState ? 'transition-none' : 'transition-all duration-300'
              } ${
                isLt2026
                  ? 'bg-gradient-to-b from-[#3a1c0b] to-[#251207] border-[#5c2d13] text-amber-100'
                  : isLightUi 
                    ? 'bg-white border-slate-200 text-slate-800' 
                    : isMidnightUi
                      ? 'bg-black border-zinc-900 text-zinc-100'
                      : isGrayUi
                        ? 'bg-[#485058] border-slate-650 text-white'
                        : 'bg-slate-900 border-slate-800/80 text-white'
              }`}
            >
              {/* Unavailable for Passengers Warning Tape Banner */}
              {(() => {
                const { isUnavailable: isLineUnavailable, warningText: warnText } = getLineUnavailableStatus(selectedVehicle, selectedCourse, selectedLineId, customRoutes);

                if (!isLineUnavailable) return null;

                return (
                  <div className="relative mx-1.5 my-1 rounded-lg overflow-hidden shadow-xs border border-red-600/90 shrink-0 select-none animate-fade-in">
                    {/* Red/White Construction Warning Tape Diagonal Stripes Bar */}
                    <div 
                      className="px-2 py-1 flex items-center justify-between text-white font-black text-xs shadow-inner"
                      style={{
                        background: 'repeating-linear-gradient(-45deg, #dc2626, #dc2626 10px, #ffffff 10px, #ffffff 20px)',
                      }}
                    >
                      <div className="px-2 py-0.5 rounded-md bg-red-950/90 text-amber-200 flex items-center gap-1.5 border border-red-500/80 shadow-xs">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        <span className="font-extrabold tracking-tight text-[11px]">
                          {warnText}
                        </span>
                      </div>
                      {/* White circle inside Red circle STOP Sign Icon */}
                      <div className="w-5 h-5 rounded-full bg-red-600 border-2 border-white flex items-center justify-center shadow-xs shrink-0" title="Znak STOP">
                        <div className="w-2 h-2 rounded-full bg-white" />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* No GPS Estimated Location Notice Box with 5-second progress bar */}
              {panelGpsNoticeVisible && (selectedVehicle?.isNoGps || selectedVehicle?.isDummy) && (
                <div className="relative mx-4 my-2 p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/80 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-xs flex items-start gap-3 shadow-md shrink-0 overflow-hidden">
                  <Info className="h-4.5 w-4.5 text-sky-500 shrink-0 mt-0.5 animate-pulse" />
                  <div className="flex-1">
                    <div className="font-extrabold text-sky-900 dark:text-sky-100 text-xs flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <span>Uwaga! Szacowana Pozycja</span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-200 dark:bg-sky-900 text-sky-800 dark:text-sky-200 text-[9px] font-black uppercase">
                          Brak GPS
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPanelGpsNoticeVisible(false)}
                        className="p-1 rounded-lg hover:bg-sky-200 dark:hover:bg-sky-900 text-sky-600 dark:text-sky-300 transition-colors cursor-pointer"
                        title="Zamknij powiadomienie"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="text-[11px] text-sky-800 dark:text-sky-300 font-medium leading-relaxed mt-0.5">
                      Pozycja tego pojazdu jest szacowaną lokalizacją na podstawie rozkładu (brak sygnału GPS pojazdu).
                    </div>
                  </div>
                  {/* 5-second animated progress bar */}
                  <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-sky-200/60 dark:bg-sky-900/40">
                    <div
                      className="h-full bg-sky-500 dark:bg-sky-400 transition-all duration-75 ease-linear"
                      style={{ width: `${panelGpsNoticeProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="relative flex-1 overflow-hidden flex flex-col">
                {(isRouteLoading || (loadingBrigadeSchedule && vehicleSubPage === 'brigade')) && (
                  <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-[3px] transition-all duration-300 ${
                    isLightUi ? 'bg-white/85' : 'bg-zinc-950/85'
                  }`}>
                    <div className="flex flex-col items-center gap-3 animate-pulse">
                      <div className="relative w-12 h-12">
                        <div className={`absolute inset-0 rounded-full border-4 ${isLightUi ? 'border-slate-300/35' : 'border-indigo-500/20'}`} />
                        <div className={`absolute inset-0 rounded-full border-4 border-t-transparent animate-spin ${isLightUi ? 'border-slate-800' : 'border-indigo-500'}`} />
                      </div>
                      <span className={`text-xs font-black tracking-wider uppercase ${
                        isLightUi ? 'text-slate-500' : 'text-slate-400'
                      }`}>
                        {loadingBrigadeSchedule 
                          ? (language === 'pl' ? 'Ładowanie rozkładu...' : 'Loading schedule...')
                          : (language === 'pl' ? 'Ładowanie trasy...' : 'Loading route...')
                        }
                      </span>
                    </div>
                  </div>
                )}
                <AnimatePresence initial={false} mode="wait">
                  {vehicleSubPage === 'route' ? (
                    <motion.div
                      key="route"
                      custom={false}
                      variants={{
                        enter: (isInfo: boolean) => ({
                          x: isInfo ? '100%' : '-100%',
                          opacity: 0
                        }),
                        center: {
                          x: 0,
                          opacity: 1
                        },
                        exit: (isInfo: boolean) => ({
                          x: isInfo ? '-100%' : '100%',
                          opacity: 0
                        })
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      className="absolute inset-0 flex flex-col"
                    >
                      <div className="flex-1 min-h-0 flex flex-col relative w-full">
                        {(loadingBrigadeSchedule || (isPragueVehicle && (isRouteLoading || stopsList.length === 0) && !isVehicleOffRoute)) ? (
                          <div className="flex-1 flex flex-col items-center justify-center py-8 gap-3 border border-dashed border-indigo-500/20 rounded-2xl bg-indigo-500/5 select-none my-1 mx-4">
                            <RefreshCw className="h-6 w-6 text-indigo-500 animate-spin" />
                            <span className="text-xs font-black text-indigo-500 tracking-wider uppercase">{language === 'pl' ? 'POBIERANIE TRASY...' : 'FETCHING ROUTE...'}</span>
                            <span className="text-[10px] text-slate-400 font-bold uppercase text-center max-w-[200px]">
                              {language === 'pl' ? (isPragueVehicle ? 'Wczytywanie przystanków i trasy PID' : 'Szczytywanie trasy z rozkładu') : 'Extracting route from GTFS schedule'}
                            </span>
                          </div>
                        ) : (stopsList.length === 0 || isVehicleOffRoute) ? (
                          <div className={`flex-1 flex flex-col items-center justify-center py-6 px-4 gap-3 select-none my-2 mx-4 rounded-2xl ${
                            isLightUi 
                              ? 'bg-slate-50/95 border border-slate-200 text-slate-800 shadow-md' 
                              : ((useDelayColorForEverything || useDelayColorForPanel || colorMarkersByDelay) 
                                ? 'bg-slate-800/90 border border-slate-700 text-slate-200' 
                                : 'bg-slate-900/90 border border-slate-800 text-slate-200')
                          } shadow-xl backdrop-blur-md`}>
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center shadow-inner border ${
                              isLightUi ? 'bg-amber-100/90 border-amber-300/80 text-amber-600' : 'bg-slate-700/80 border-slate-600 text-slate-300'
                            }`}>
                              <AlertTriangle className={`h-6 w-6 animate-pulse ${isLightUi ? 'text-amber-600' : 'text-slate-300'}`} />
                            </div>
                            <div className="flex flex-col items-center gap-1 text-center">
                              <span className={`text-sm font-black uppercase tracking-wide ${isLightUi ? 'text-slate-900' : 'text-slate-100'}`}>
                                {language === 'pl' ? 'brak informacji o trasie' : 'no route information'}
                              </span>
                              <span className={`text-[11.5px] font-medium max-w-[280px] leading-relaxed ${isLightUi ? 'text-slate-600' : 'text-slate-400'}`}>
                                {language === 'pl' ? 'Pojazd zjechał z trasy lub brak zdefiniowanego przebiegu dla tego kursu' : 'Vehicle is off route or route information is unavailable'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
                              {!isPragueVehicle && (
                                <button 
                                  id="btn-offroute-brigade"
                                  onClick={() => setVehicleSubPage('brigade')}
                                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md active:scale-95 border ${
                                    isLightUi 
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800' 
                                      : 'bg-slate-700 hover:bg-slate-600 border-slate-600 text-white'
                                  }`}
                                >
                                  <Calendar className={`h-4 w-4 ${isLightUi ? 'text-slate-600' : 'text-slate-300'}`} />
                                  <span>{language === 'pl' ? 'Rozkład brygady' : 'Brigade timetable'}</span>
                                </button>
                              )}
                              <button 
                                id="btn-offroute-map"
                                onClick={() => {
                                  setFollowing(true);
                                  if (mapRef.current && currentVehicleData) {
                                    const offsetCoords = getOffsetLatLng(currentVehicleData.lat, currentVehicleData.lng, panelHeight / 2);
                                    safeFlyTo(offsetCoords, Math.max(mapRef.current.getZoom(), 16), { duration: 1.2 });
                                  }
                                }}
                                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md active:scale-95 border ${
                                  isLightUi 
                                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800' 
                                    : 'bg-slate-700 hover:bg-slate-600 border-slate-600 text-white'
                                }`}
                              >
                                <Crosshair className={`h-4 w-4 ${isLightUi ? 'text-slate-600' : 'text-slate-300'}`} />
                                <span>{language === 'pl' ? 'Pokaż na mapie' : 'Show on map'}</span>
                              </button>
                            </div>
                          </div>
                        ) : !horizontalScheduleLayout ? (
                          // BEAUTIFUL VERTICAL TIMETABLE SCHEDULE (DEFAULT)
                          <div 
                            className={`overflow-y-auto overflow-x-hidden ${isLt2026 ? 'retro-scrollbar' : 'custom-scrollbar'} select-none flex-1 px-1.5 py-2 w-full text-left`}
                            id={`stops-seq-scroll-${currentVehicleData.id}`}
                            onScroll={handleStopsSeqInteraction}
                            onTouchStart={handleStopsSeqInteraction}
                            onWheel={handleStopsSeqInteraction}
                            onMouseDown={handleStopsSeqInteraction}
                          >
                            <div className="flex flex-col relative gap-0 w-full pb-1">
                              {stopsList.map((stop: any, origIdx: number) => {
                                const isDeparted = origIdx < closestIndex;
                                const isCurrent = origIdx === closestIndex;
                                const isFuture = origIdx > closestIndex;
                                
                                let etaLabel = '';
                                
                                const now = getLocalTime();
                                const diffIndex = origIdx - closestIndex;
                                const baseOffsetMs = diffIndex * 90 * 1000;
                                
                                // Determine the base start time of the course if stops don't have static times
                                let courseStartH = now.getHours();
                                let courseStartM = now.getMinutes();
                                const courseTimeStr = selectedCourse?.startTime || (currentVehicleData as any).startTime || (currentVehicleData as any).scheduledTime || '';
                                if (courseTimeStr && courseTimeStr.includes(':')) {
                                  const parts = courseTimeStr.split(':').map(Number);
                                  courseStartH = parts[0] !== undefined ? parts[0] : courseStartH;
                                  courseStartM = parts[1] !== undefined ? parts[1] : courseStartM;
                                }

                                let schedTime: Date;
                                let actualTime: Date;
                                
                                if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) {
                                  // For offline/simulated routes, base the time on the course's scheduled start time, not the current wall clock!
                                  const baseMinutes = courseStartH * 60 + courseStartM + origIdx * 1.5;
                                  const targetH = Math.floor(baseMinutes / 60) % 24;
                                  const targetM = Math.round(baseMinutes % 60);
                                  schedTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), targetH, targetM, 0);
                                  actualTime = new Date(schedTime.getTime());
                                } else {
                                  schedTime = new Date(now.getTime() + baseOffsetMs - (currentVehicleData.delayMinutes || 0) * 60 * 1000);
                                  actualTime = new Date(now.getTime() + baseOffsetMs);
                                }
                                
                                let schedHH = '';
                                let schedMM = '';
                                if ((stop as any).departureTime) {
                                  const parts = (stop as any).departureTime.split(':');
                                  schedHH = parts[0];
                                  schedMM = parts[1];
                                } else if ((stop as any).arrivalTime) {
                                  const parts = (stop as any).arrivalTime.split(':');
                                  schedHH = parts[0];
                                  schedMM = parts[1];
                                } else {
                                  schedHH = String(schedTime.getHours()).padStart(2, '0');
                                  schedMM = String(schedTime.getMinutes()).padStart(2, '0');
                                }

                                let actualHH = '';
                                let actualMM = '';
                                if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) {
                                  actualHH = schedHH;
                                  actualMM = schedMM;
                                } else if ((stop as any).departureTime || (stop as any).arrivalTime) {
                                  const [sh, sm] = ((stop as any).departureTime || (stop as any).arrivalTime).split(':').map(Number);
                                  const delay = currentVehicleData.delayMinutes !== undefined ? (currentVehicleData.delayMinutes || 0) : 0;
                                  const schedMin = sh * 60 + sm;
                                  let actualMin = schedMin + delay;
                                  if (actualMin < 0) actualMin += 24 * 60;
                                  actualMin %= 24 * 60;
                                  actualHH = String(Math.floor(actualMin / 60)).padStart(2, '0');
                                  actualMM = String(actualMin % 60).padStart(2, '0');
                                } else {
                                  actualHH = String(actualTime.getHours()).padStart(2, '0');
                                  actualMM = String(actualTime.getMinutes()).padStart(2, '0');
                                }

                                if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) {
                                  etaLabel = '';
                                }
                                
                                const hasDelay = currentVehicleData.delayMinutes > 0;

                                if (isDeparted) {
                                  // Already departed stops don't show ETA remaining
                                } else if (isCurrent) {
                                  const timePart = (stop as any).departureTime || (stop as any).arrivalTime;
                                  let showEtaFromTime = false;
                                  let diffMins = 0;
                                  if (timePart) {
                                    try {
                                      const [sh, sm] = timePart.split(':').map(Number);
                                      const delay = currentVehicleData.delayMinutes || 0;
                                      const stopSchedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0);
                                      const stopPredictedDate = new Date(stopSchedDate.getTime() + delay * 60 * 1000);
                                      let diffMs = stopPredictedDate.getTime() - now.getTime();
                                      if (diffMs < -12 * 60 * 60 * 1000) diffMs += 24 * 60 * 60 * 1000;
                                      diffMins = Math.round(diffMs / (60 * 1000));
                                      if (diffMins >= 2) {
                                        showEtaFromTime = true;
                                      }
                                    } catch (e) {}
                                  }

                                  if (showEtaFromTime) {
                                    etaLabel = `${diffMins} min`;
                                  } else {
                                    const mSpeed = Math.max(3, (calculatedSpeedsRef.current[currentVehicleData.id] || currentVehicleData.speed || 15) / 3.6);
                                    const seconds = Math.round(minDistance / mSpeed);
                                    if (seconds < 15) {
                                      etaLabel = '>>>';
                                    } else {
                                      etaLabel = `${Math.ceil(seconds / 60)} min`;
                                    }
                                  }
                                } else {
                                  // Try to calculate ETA based on scheduled time + delay compared to current time
                                  const timePart = (stop as any).departureTime || (stop as any).arrivalTime;
                                  if (timePart) {
                                    try {
                                      const [sh, sm] = timePart.split(':').map(Number);
                                      const delay = currentVehicleData.delayMinutes || 0;
                                      const stopSchedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0);
                                      const stopPredictedDate = new Date(stopSchedDate.getTime() + delay * 60 * 1000);
                                      let diffMs = stopPredictedDate.getTime() - now.getTime();
                                      // Handle midnight wrap-around
                                      if (diffMs < -12 * 60 * 60 * 1000) {
                                        diffMs += 24 * 60 * 60 * 1000;
                                      }
                                      const diffMins = Math.round(diffMs / (60 * 1000));
                                      etaLabel = diffMins > 0 ? `${diffMins} min` : '1 min';
                                    } catch (err) {
                                      // Fallback to distance estimation
                                      const extraSec = (origIdx - closestIndex) * 90;
                                      const mSpeed = Math.max(3, (calculatedSpeedsRef.current[currentVehicleData.id] || currentVehicleData.speed || 15) / 3.6);
                                      const totalSec = Math.round(minDistance / mSpeed) + extraSec;
                                      etaLabel = `${Math.max(1, Math.round(totalSec / 60))} min`;
                                    }
                                  } else {
                                    // Fallback
                                    const extraSec = (origIdx - closestIndex) * 90;
                                    const mSpeed = Math.max(3, (calculatedSpeedsRef.current[currentVehicleData.id] || currentVehicleData.speed || 15) / 3.6);
                                    const totalSec = Math.round(minDistance / mSpeed) + extraSec;
                                    etaLabel = `${Math.max(1, Math.round(totalSec / 60))} min`;
                                  }
                                }

                                if (currentVehicleData.id === 'offline-course') {
                                  etaLabel = '';
                                }

                                const isFocusedStop = scrolledStopId === stop.id;

                                // Calculate Polish & English status words
                                let statusWord = '';
                                let statusColorClass = 'text-emerald-500 dark:text-emerald-400';
                                
                                // Find index of the last public stop
                                const lastPublicIndex = (() => {
                                  for (let i = stopsList.length - 1; i >= 0; i--) {
                                    if (stopsList[i].name !== 'Niedostępny dla podróżnych') {
                                      return i;
                                    }
                                  }
                                  return stopsList.length - 1;
                                })();

                                const activeDelayHex = getDelayColorHex(currentVehicleData.delayMinutes, colorMarkersByDelay, invertedPunctuality);
                                let isLiveDelayStatus = false;

                                if (stop.name === 'Niedostępny dla podróżnych') {
                                  statusWord = language === 'pl' ? 'Niedostępny' : 'Not accessible';
                                  statusColorClass = 'text-rose-500 font-normal';
                                } else if (origIdx === lastPublicIndex) {
                                  statusWord = language === 'pl' ? 'Dla wysiadających' : 'Alighting stop';
                                  statusColorClass = 'text-amber-500 font-normal';
                                } else if (isDeparted) {
                                  statusWord = language === 'pl' ? 'Odjechał' : 'Departed';
                                  statusColorClass = isLightUi ? 'text-slate-400 font-normal' : 'text-slate-500 font-normal';
                                } else if (origIdx === 0 && ((currentVehicleData as any).isLayover || (currentVehicleData.speed === 0 && activeSegmentProgress < 0.05))) {
                                  statusWord = language === 'pl' ? 'Oczekiwanie na odjazd' : 'Waiting for departure';
                                  statusColorClass = 'text-amber-500 font-semibold';
                                } else if (currentVehicleData.delayMinutes > 0) {
                                  statusWord = language === 'pl' ? `Opóźniony ${currentVehicleData.delayMinutes} min` : `Delayed ${currentVehicleData.delayMinutes} min`;
                                  statusColorClass = 'font-bold';
                                  isLiveDelayStatus = true;
                                } else if (currentVehicleData.delayMinutes < 0) {
                                  const minsAhead = Math.abs(currentVehicleData.delayMinutes);
                                  statusWord = language === 'pl' ? `${minsAhead} min przed czasem` : `${minsAhead} min ahead`;
                                  statusColorClass = 'font-semibold';
                                  isLiveDelayStatus = true;
                                } else if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline || currentVehicleData.delayMinutes === undefined || currentVehicleData.delayMinutes === null) {
                                  statusWord = language === 'pl' ? 'Brak danych o opóźnieniu' : 'No delay data';
                                  statusColorClass = isLightUi ? 'text-slate-500 font-semibold' : 'text-zinc-400 font-semibold';
                                } else {
                                  statusWord = language === 'pl' ? 'Planowo' : 'On time';
                                  statusColorClass = 'font-semibold';
                                  isLiveDelayStatus = true;
                                }

                                const isTrainRow = currentVehicleData.type === 'train' || currentVehicleData.carrier === 'ČD';

                                if (isTrainRow) {
                                  const arrTimeStr = stop.arrivalTime ? String(stop.arrivalTime).slice(0, 5) : '';
                                  const depTimeStr = stop.departureTime ? String(stop.departureTime).slice(0, 5) : '';
                                  const hasDiffTimes = arrTimeStr && depTimeStr && arrTimeStr !== depTimeStr;

                                  let etaNum = '';
                                  let etaUnit = '';
                                  if (etaLabel && etaLabel.toLowerCase().includes('min')) {
                                    const parts = etaLabel.trim().split(/\s+/);
                                    etaNum = parts[0];
                                    etaUnit = parts[1] || 'min';
                                  } else if (etaLabel) {
                                    etaNum = etaLabel;
                                  }

                                  const cleanPlatform = stop.platform ? String(stop.platform).replace(/^Peron\s*/i, '') : '';
                                  const cleanTrack = stop.track ? String(stop.track).replace(/^Tor\s*/i, '') : '';
                                  const platformStr = cleanPlatform ? ` · Peron ${cleanPlatform}` : '';
                                  const trackStr = cleanTrack ? ` · Tor ${cleanTrack}` : '';
                                  const fullSubDetails = `${platformStr}${trackStr}`;

                                  return (
                                    <div
                                      key={`${stop.id}-${origIdx}`}
                                      id={isCurrent ? `veh-stop-${currentVehicleData.id}-active` : undefined}
                                      data-stop-id={stop.id}
                                      className={`relative flex items-center w-full min-h-[48px] py-1.5 px-3 transition-colors cursor-pointer rounded-lg ${
                                        isCurrent 
                                          ? (isLightUi ? 'bg-amber-100/80 border border-amber-300/60' : 'bg-white/10') 
                                          : isFocusedStop 
                                            ? (isLightUi ? 'bg-slate-100' : 'bg-white/5') 
                                            : (isLightUi ? 'hover:bg-slate-100/70' : 'hover:bg-white/5')
                                      }`}
                                      onClick={() => {
                                        userClickedStopRef.current = true;
                                        setScrolledStopId(scrolledStopId === stop.id ? null : stop.id);
                                        setFollowing(false);
                                        if (mapRef.current) {
                                          const targetZoom = Math.max(mapRef.current.getZoom(), 15);
                                          const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, panelHeight / 2, targetZoom);
                                          safeFlyTo(offsetCoords, targetZoom);
                                        }
                                      }}
                                    >
                                      {/* 1. Time column on far left */}
                                      <div className="w-12 shrink-0 flex flex-col items-end justify-center pr-3 z-10 select-none text-right">
                                        {hasDiffTimes ? (
                                          <>
                                            <span className={`font-mono font-bold text-[13px] leading-tight ${isLightUi ? 'text-slate-800' : 'text-zinc-300'}`}>{arrTimeStr}</span>
                                            <span className={`font-mono font-medium text-[12px] leading-tight ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>{depTimeStr}</span>
                                          </>
                                        ) : (
                                          <span className={`font-mono font-bold text-[13px] leading-tight ${isLightUi ? 'text-slate-800' : 'text-zinc-300'}`}>
                                            {depTimeStr || arrTimeStr || `${schedHH}:${schedMM}`}
                                          </span>
                                        )}
                                      </div>

                                      {/* 2. Timeline Circle Node */}
                                      <div className="w-6 shrink-0 flex justify-center items-center relative z-10 h-full">
                                        <div
                                          className="absolute bg-[#85761a]"
                                          style={{
                                            left: '50%',
                                            transform: 'translateX(-50%)',
                                            top: origIdx === 0 ? '50%' : '-16px',
                                            bottom: origIdx === stopsList.length - 1 ? '50%' : '-16px',
                                            width: '5px',
                                            zIndex: 1,
                                          }}
                                        />
                                        <div
                                          className={`w-3.5 h-3.5 rounded-full z-10 border-2 border-[#85761a] transition-all ${
                                            isCurrent ? 'bg-[#fde047] scale-125 ring-2 ring-amber-400/50' : 'bg-white'
                                          }`}
                                        />
                                      </div>

                                      {/* 3. Stop Name and Subtitle ("Planowo · Peron 3 · Tor 502") */}
                                      <div className="flex-1 min-w-0 flex flex-col text-left pl-3 justify-center z-10">
                                        <h4 className={`text-[14px] sm:text-[15px] leading-snug truncate ${
                                          isDeparted 
                                            ? (isLightUi ? 'text-slate-400 font-normal' : 'text-zinc-400 font-normal') 
                                            : isCurrent 
                                              ? (isLightUi ? 'text-slate-950 font-black' : 'text-white font-extrabold') 
                                              : (isLightUi ? 'text-slate-900 font-bold' : 'text-zinc-100 font-bold')
                                        }`}>
                                          {stop.name}
                                        </h4>
                                        <div className="text-[11px] sm:text-[12px] font-normal leading-tight truncate mt-0.5 flex items-center">
                                          <span className={statusWord.toLowerCase().includes('opóźn') || statusWord.toLowerCase().includes('delaye') ? (isLightUi ? 'text-rose-600 font-bold' : 'text-rose-400 font-bold') : (isLightUi ? 'text-emerald-700 font-bold' : 'text-emerald-400 font-bold')}>
                                            {statusWord}
                                          </span>
                                          <span className={isLightUi ? 'text-slate-600 font-medium' : 'text-zinc-300 font-medium'}>{fullSubDetails}</span>
                                        </div>
                                      </div>

                                      {/* 4. ETA Countdown Column (Stacked "2" / "min") */}
                                      {etaNum && !isDeparted && (
                                        <div className="flex flex-col items-end justify-center shrink-0 pl-2 ml-auto text-right font-mono select-none z-10">
                                          <span className={`font-extrabold text-[15px] leading-none ${isLightUi ? 'text-slate-900' : 'text-white'}`}>{etaNum}</span>
                                          {etaUnit && <span className={`font-medium text-[10.5px] leading-none mt-0.5 ${isLightUi ? 'text-slate-600' : 'text-zinc-400'}`}>{etaUnit}</span>}
                                        </div>
                                      )}
                                    </div>
                                  );
                                }

                                return (
                                  <div 
                                    key={`${stop.id}-${origIdx}`} 
                                    id={isCurrent ? `veh-stop-${currentVehicleData.id}-active` : undefined}
                                    data-stop-id={stop.id}
                                    className={`relative flex items-center w-full h-[54px] shrink-0 px-3 rounded-xl transition-all duration-300 cursor-pointer ${
                                      isCurrent 
                                        ? (isLightUi ? 'bg-indigo-50/75 border border-indigo-200/50 shadow-sm' : 'bg-white/10 border border-white/10 shadow-md')
                                        : isFocusedStop 
                                          ? (isLightUi ? 'bg-slate-100/70 border border-slate-300 shadow-sm' : 'bg-white/5 border border-white/20 shadow-md') 
                                          : 'border border-transparent ' + (isLightUi ? 'hover:bg-slate-50/50' : 'hover:bg-white/2')
                                    }`}
                                    style={(() => {
                                      let itemCol = lineCol;
                                      if (currentVehicleData.delayMinutes < 0) {
                                        itemCol = isLightUi ? '#0284c7' : '#38bdf8'; // Sky blue / light blue
                                      }
                                      const rowZIndex = activeSegmentIndex === origIdx ? 15 : (isCurrent ? 10 : 1);
                                      if (isCurrent && !isLightUi) {
                                        return { backgroundColor: `${itemCol}25`, borderColor: `${itemCol}50`, zIndex: rowZIndex };
                                      }
                                      if (isCurrent && isLightUi) {
                                        return { backgroundColor: `${itemCol}12`, borderColor: `${itemCol}35`, zIndex: rowZIndex };
                                      }
                                      if (isFocusedStop && !isLightUi) {
                                        return { backgroundColor: `${itemCol}15`, borderColor: `${itemCol}40`, zIndex: rowZIndex };
                                      }
                                      if (isFocusedStop && isLightUi) {
                                        return { backgroundColor: `${itemCol}08`, borderColor: `${itemCol}25`, zIndex: rowZIndex };
                                      }
                                      return { zIndex: rowZIndex };
                                    })()}
                                    onClick={() => {
                                      userClickedStopRef.current = true;
                                      setScrolledStopId(scrolledStopId === stop.id ? null : stop.id);
                                      setFollowing(false);
                                      if (mapRef.current) {
                                        const targetZoom = Math.max(mapRef.current.getZoom(), 15);
                                        const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, panelHeight / 2, targetZoom);
                                        safeFlyTo(offsetCoords, targetZoom);
                                      }
                                    }}
                                  >
                                    {/* Column 1: Times (Rock-solid fixed width shifted to the left) */}
                                    <div className="w-12 shrink-0 flex flex-col items-end justify-center text-right select-none pr-2 z-10">
                                      {isDeparted && hideDepartedDelay ? (
                                        <div className="flex flex-col items-end leading-none opacity-70">
                                          <span className={`font-mono font-bold text-[13px] leading-none ${isLt2026 ? 'text-amber-200/70' : (isLightUi ? 'text-slate-600' : 'text-slate-400')}`}>
                                            {schedHH}:{schedMM}
                                          </span>
                                        </div>
                                      ) : (
                                        <div className={`flex flex-col items-end leading-none ${isDeparted ? 'opacity-70' : ''}`}>
                                          {currentVehicleData.delayMinutes !== 0 && (
                                            <span className={`line-through opacity-60 font-normal text-[10px] mb-0.5 ${isLt2026 ? 'text-amber-200/50' : (isLightUi ? 'text-slate-450' : 'text-slate-500')}`}>{schedHH}:{schedMM}</span>
                                          )}
                                          <span 
                                            className="font-mono font-black text-[14px] leading-none"
                                            style={origIdx === lastPublicIndex 
                                              ? { color: '#fbbf24', textDecoration: 'underline' } 
                                              : { color: activeDelayHex }
                                            }
                                          >
                                            {actualHH}:{actualMM}
                                          </span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Column 2: Circle Node Container (Self-contained, centered alignment) */}
                                    <div className="w-12 shrink-0 flex justify-center items-center relative h-full min-h-[32px] z-10">
                                      {/* Continuous Vertical Line Segment absolute-positioned inside Column 2 (perfectly straight connection!) */}
                                      <div 
                                        className="absolute transition-none"
                                        style={{
                                          left: '50%',
                                          transform: 'translateX(-50%)',
                                          top: origIdx === 0 ? '50%' : '-16px',
                                          bottom: origIdx === stopsList.length - 1 ? '50%' : '-16px',
                                          width: '6px',
                                          backgroundColor: lineCol,
                                          opacity: 1,
                                          zIndex: 1,
                                          transition: 'none'
                                        }}
                                      />

                                      {/* Moving Vehicle Badge absolute-positioned inside Column 2 (floating perfectly straight on the line) */}
                                      {activeSegmentIndex === origIdx && (
                                        <div 
                                          className="absolute z-20 w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-md border-2 border-white"
                                          style={{ 
                                            backgroundColor: lineCol,
                                            left: '50%',
                                            top: `calc(50% + ${activeSegmentProgress * 100}%)`,
                                            transform: 'translate(-50%, -50%)',
                                          }}
                                        >
                                          {currentVehicleData.type === 'train' || currentVehicleData.carrier === 'ČD' ? (
                                            <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                              <path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" />
                                            </svg>
                                          ) : currentVehicleData.type === 'tram' ? (
                                            <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                              <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                                            </svg>
                                          ) : (
                                            <i className="fa-solid fa-bus-simple text-[9.5px] text-white"></i>
                                          )}
                                        </div>
                                      )}

                                      {/* Circle Node Icon */}
                                      <div className="z-10 relative flex items-center justify-center">
                                        {(() => {
                                          const isLastStop = origIdx === stopsList.length - 1;
                                          return (
                                            <div 
                                              className={`w-6 h-6 rounded-full shrink-0 z-10 shadow-sm border-2 flex items-center justify-center font-extrabold transition-all duration-300 ${
                                                isCurrent 
                                                  ? 'ring-4 ring-indigo-500/25 scale-110' 
                                                  : 'border-black'
                                              }`}
                                              style={{ 
                                                backgroundColor: isLastStop ? lineCol : '#ffffff', 
                                                color: isLastStop ? '#ffffff' : (isCurrent ? lineCol : '#000000'),
                                                borderColor: isLastStop ? lineCol : (isCurrent ? lineCol : '#000000')
                                              }}
                                            >
                                              {isCurrent && (
                                                <div 
                                                  className="absolute inset-0 rounded-full animate-ping opacity-25"
                                                  style={{ backgroundColor: lineCol, transform: 'scale(1.4)' }}
                                                />
                                              )}
                                              <span className="text-[10px] font-mono font-bold relative z-10">
                                                {origIdx + 1}
                                              </span>
                                            </div>
                                          );
                                        })()}
                                      </div>
                                    </div>

                                    {/* Column 3: Stop Name and status (Beautifully enlarged & clear) */}
                                    <div className="flex-1 min-w-0 flex flex-col text-left pl-2 pr-1 justify-center z-10">
                                      <h4 className={`text-[15px] leading-snug truncate flex items-center gap-1.5 ${
                                        isLt2026
                                          ? (isDeparted ? 'text-amber-200/50 font-normal text-[14.5px]' : isCurrent ? 'text-amber-300 font-bold text-[16px]' : 'text-amber-100 font-bold')
                                          : (isDeparted 
                                              ? (isLightUi ? 'text-slate-400 font-normal text-[14.5px]' : 'text-slate-500 font-normal text-[14.5px]') 
                                              : isCurrent 
                                                ? (isLightUi ? 'text-slate-950 font-bold text-[16px]' : 'text-white font-bold text-[16px]') 
                                                : (isLightUi ? 'text-slate-700 font-medium' : 'text-slate-300 font-medium'))
                                      }`}>
                                        {(origIdx === 0 || statusWord === (language === 'pl' ? 'Oczekiwanie na odjazd' : 'Waiting for departure') || statusWord === 'Oczekiwanie na odjazd' || statusWord === 'Waiting') && (
                                          <svg className="w-4.5 h-4.5 shrink-0 fill-current text-red-500" viewBox="0 0 24 24">
                                            <path d="M7 11v2h10v-2zm5-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8" />
                                          </svg>
                                        )}
                                        {isStopOnDemand(stop, currentVehicleData?.lineId || selectedVehicle?.lineId || selectedCourse?.routeId) && <PulsingHandIcon className="w-4 h-4" />}
                                        <span className="truncate">{stop.name}</span>
                                        {showStopNumbersInRoutePanel && (
                                          <span className="text-[9.5px] font-bold opacity-60 ml-1 font-mono shrink-0">
                                            {formatStopNumberDisplay(stop)}
                                          </span>
                                        )}
                                      </h4>
                                      <span 
                                        className={`text-[12px] tracking-tight flex items-center gap-1 ${
                                          statusWord === (language === 'pl' ? 'Odjechał' : 'Departed') || 
                                          statusWord.toLowerCase().includes('opóźnion') || 
                                          statusWord.toLowerCase().includes('delay') || 
                                          statusWord.toLowerCase().includes('przed czasem') || 
                                          statusWord.toLowerCase().includes('ahead')
                                            ? 'font-medium' 
                                            : 'font-semibold'
                                        } ${statusColorClass}`}
                                        style={isLiveDelayStatus ? { color: activeDelayHex } : undefined}
                                      >
                                        {(currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) && !isDeparted && stop.name !== 'Niedostępny dla podróżnych' && origIdx !== lastPublicIndex && (
                                          <svg className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" viewBox="0 0 24 24" style={{ overflow: 'visible' }}>
                                            <path fill="currentColor" d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4m8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7" />
                                            <line x1="3" y1="21" x2="21" y2="3" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
                                          </svg>
                                        )}
                                        <span>{statusWord}</span>
                                      </span>

                                      {/* Peron i Tor info */}
                                      {(stop.platform || stop.track) && (
                                        <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[10px] font-mono font-bold">
                                          {stop.platform && (
                                            <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                                              {stop.platform.startsWith('Peron') ? stop.platform : `Peron ${stop.platform}`}
                                            </span>
                                          )}
                                          {stop.track && (
                                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                              {stop.track.startsWith('Tor') ? stop.track : `Tor ${stop.track}`}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* Column 4: Countdown (Very prominent on the absolute right) */}
                                    <div className="flex items-center gap-2.5 shrink-0 pl-3 select-none ml-auto text-right z-10">
                                      {etaLabel && !isDeparted && (
                                        <div 
                                          className="flex flex-col items-center justify-center text-center select-none"
                                          style={{ 
                                            color: origIdx === lastPublicIndex 
                                              ? '#fbbf24' 
                                              : activeDelayHex,
                                            textDecoration: origIdx === lastPublicIndex ? 'underline' : undefined
                                          }}
                                        >
                                          {String(etaLabel || '').includes(' min') ? (
                                            <>
                                              <span className="font-sans font-black tracking-tight text-[17px] leading-none">
                                                {String(etaLabel || '').replace(' min', '')}
                                              </span>
                                              <span className="text-[9px] font-sans font-black tracking-tight uppercase leading-none mt-[2px] opacity-90">
                                                min
                                              </span>
                                            </>
                                          ) : (
                                            <span className="font-sans font-black tracking-tight text-[15px] leading-none animate-pulse">
                                              {etaLabel}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          // THE ORIGINAL HORIZONTAL TIMELINE LAYOUT
                          <div 
                            className="overflow-x-auto overflow-y-hidden custom-scrollbar py-1 select-none flex-1 flex items-center snap-x snap-mandatory"
                            id={`stops-seq-scroll-${currentVehicleData.id}`}
                            onScroll={handleStopsSeqInteraction}
                            onTouchStart={handleStopsSeqInteraction}
                            onWheel={handleStopsSeqInteraction}
                            onMouseDown={handleStopsSeqInteraction}
                          >
                            <div className="flex flex-row relative items-center gap-0 py-2 h-full min-w-max px-8">
                              {stopsList.map((stop: any, origIdx: number) => {
                                const isDeparted = origIdx < closestIndex;
                                const isCurrent = origIdx === closestIndex;
                                const isFuture = origIdx > closestIndex;
                                
                                let etaLabel = '';
                                
                                const now = getLocalTime();
                                const diffIndex = origIdx - closestIndex;
                                const baseOffsetMs = diffIndex * 90 * 1000;
                                
                                // Determine the base start time of the course if stops don't have static times
                                let courseStartH = now.getHours();
                                let courseStartM = now.getMinutes();
                                const courseTimeStr = selectedCourse?.startTime || (currentVehicleData as any).startTime || (currentVehicleData as any).scheduledTime || '';
                                if (courseTimeStr && courseTimeStr.includes(':')) {
                                  const parts = courseTimeStr.split(':').map(Number);
                                  courseStartH = parts[0] !== undefined ? parts[0] : courseStartH;
                                  courseStartM = parts[1] !== undefined ? parts[1] : courseStartM;
                                }

                                let schedTime: Date;
                                let actualTime: Date;
                                
                                if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) {
                                  // For offline/simulated routes, base the time on the course's scheduled start time, not the current wall clock!
                                  const baseMinutes = courseStartH * 60 + courseStartM + origIdx * 1.5;
                                  const targetH = Math.floor(baseMinutes / 60) % 24;
                                  const targetM = Math.round(baseMinutes % 60);
                                  schedTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), targetH, targetM, 0);
                                  actualTime = new Date(schedTime.getTime());
                                } else {
                                  schedTime = new Date(now.getTime() + baseOffsetMs - (currentVehicleData.delayMinutes || 0) * 60 * 1000);
                                  actualTime = new Date(now.getTime() + baseOffsetMs);
                                }
                                
                                let schedHH = '';
                                let schedMM = '';
                                if ((stop as any).departureTime) {
                                  const parts = (stop as any).departureTime.split(':');
                                  schedHH = parts[0];
                                  schedMM = parts[1];
                                } else if ((stop as any).arrivalTime) {
                                  const parts = (stop as any).arrivalTime.split(':');
                                  schedHH = parts[0];
                                  schedMM = parts[1];
                                } else {
                                  schedHH = String(schedTime.getHours()).padStart(2, '0');
                                  schedMM = String(schedTime.getMinutes()).padStart(2, '0');
                                }

                                let actualHH = '';
                                let actualMM = '';
                                if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) {
                                  actualHH = schedHH;
                                  actualMM = schedMM;
                                } else if ((stop as any).departureTime || (stop as any).arrivalTime) {
                                  const [sh, sm] = ((stop as any).departureTime || (stop as any).arrivalTime).split(':').map(Number);
                                  const delay = currentVehicleData.delayMinutes !== undefined ? (currentVehicleData.delayMinutes || 0) : 0;
                                  const schedMin = sh * 60 + sm;
                                  let actualMin = schedMin + delay;
                                  if (actualMin < 0) actualMin += 24 * 60;
                                  actualMin %= 24 * 60;
                                  actualHH = String(Math.floor(actualMin / 60)).padStart(2, '0');
                                  actualMM = String(actualMin % 60).padStart(2, '0');
                                } else {
                                  actualHH = String(actualTime.getHours()).padStart(2, '0');
                                  actualMM = String(actualTime.getMinutes()).padStart(2, '0');
                                }

                                if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) {
                                  etaLabel = '';
                                }
                                
                                const hasDelay = currentVehicleData.delayMinutes > 0;

                                if (isDeparted) {
                                  // Already departed stops don't show ETA remaining
                                } else if (isCurrent) {
                                  const timePart = (stop as any).departureTime || (stop as any).arrivalTime;
                                  let showEtaFromTime = false;
                                  let diffMins = 0;
                                  if (timePart) {
                                    try {
                                      const [sh, sm] = timePart.split(':').map(Number);
                                      const delay = currentVehicleData.delayMinutes || 0;
                                      const stopSchedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0);
                                      const stopPredictedDate = new Date(stopSchedDate.getTime() + delay * 60 * 1000);
                                      let diffMs = stopPredictedDate.getTime() - now.getTime();
                                      if (diffMs < -12 * 60 * 60 * 1000) diffMs += 24 * 60 * 60 * 1000;
                                      diffMins = Math.round(diffMs / (60 * 1000));
                                      if (diffMins >= 2) {
                                        showEtaFromTime = true;
                                      }
                                    } catch (e) {}
                                  }

                                  if (showEtaFromTime) {
                                    etaLabel = `${diffMins} min`;
                                  } else {
                                    const mSpeed = Math.max(3, (calculatedSpeedsRef.current[currentVehicleData.id] || currentVehicleData.speed || 15) / 3.6);
                                    const seconds = Math.round(minDistance / mSpeed);
                                    if (seconds < 15) {
                                      etaLabel = '>>>';
                                    } else {
                                      etaLabel = `${Math.ceil(seconds / 60)} min`;
                                    }
                                  }
                                } else {
                                  // Try to calculate ETA based on scheduled time + delay compared to current time
                                  const timePart = (stop as any).departureTime || (stop as any).arrivalTime;
                                  if (timePart) {
                                    try {
                                      const [sh, sm] = timePart.split(':').map(Number);
                                      const delay = currentVehicleData.delayMinutes || 0;
                                      const stopSchedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0);
                                      const stopPredictedDate = new Date(stopSchedDate.getTime() + delay * 60 * 1000);
                                      let diffMs = stopPredictedDate.getTime() - now.getTime();
                                      // Handle midnight wrap-around
                                      if (diffMs < -12 * 60 * 60 * 1000) {
                                        diffMs += 24 * 60 * 60 * 1000;
                                      }
                                      const diffMins = Math.round(diffMs / (60 * 1000));
                                      etaLabel = diffMins > 0 ? `${diffMins} min` : '1 min';
                                    } catch (err) {
                                      // Fallback to distance estimation
                                      const extraSec = (origIdx - closestIndex) * 90;
                                      const mSpeed = Math.max(3, (calculatedSpeedsRef.current[currentVehicleData.id] || currentVehicleData.speed || 15) / 3.6);
                                      const totalSec = Math.round(minDistance / mSpeed) + extraSec;
                                      etaLabel = `${Math.max(1, Math.round(totalSec / 60))} min`;
                                    }
                                  } else {
                                    // Fallback
                                    const extraSec = (origIdx - closestIndex) * 90;
                                    const mSpeed = Math.max(3, (calculatedSpeedsRef.current[currentVehicleData.id] || currentVehicleData.speed || 15) / 3.6);
                                    const totalSec = Math.round(minDistance / mSpeed) + extraSec;
                                    etaLabel = `${Math.max(1, Math.round(totalSec / 60))} min`;
                                  }
                                }

                                if (currentVehicleData.id === 'offline-course') {
                                  etaLabel = '';
                                }

                                const isFocusedStop = scrolledStopId === stop.id;

                                // Calculate Polish & English status words
                                let statusWord = '';
                                let statusColorClass = 'text-emerald-500 dark:text-emerald-400';
                                
                                // Find index of the last public stop
                                const lastPublicIndex = (() => {
                                  for (let i = stopsList.length - 1; i >= 0; i--) {
                                    if (stopsList[i].name !== 'Niedostępny dla podróżnych') {
                                      return i;
                                    }
                                  }
                                  return stopsList.length - 1;
                                })();

                                const activeDelayHex = getDelayColorHex(currentVehicleData.delayMinutes, colorMarkersByDelay, invertedPunctuality);

                                if (stop.name === 'Niedostępny dla podróżnych') {
                                  statusWord = language === 'pl' ? 'Niedostępny' : 'Not accessible';
                                  statusColorClass = 'text-rose-500 font-normal';
                                } else if (origIdx === lastPublicIndex) {
                                  statusWord = language === 'pl' ? 'Dla wysiadających' : 'Alighting stop';
                                  statusColorClass = 'text-amber-500 font-normal';
                                } else if (isDeparted) {
                                  statusWord = language === 'pl' ? 'Odjechał' : 'Departed';
                                  statusColorClass = isLightUi ? 'text-slate-400 font-normal' : 'text-slate-500 font-normal';
                                } else if (origIdx === 0 && ((currentVehicleData as any).isLayover || (currentVehicleData.speed === 0 && activeSegmentProgress < 0.05))) {
                                  statusWord = language === 'pl' ? 'Oczekiwanie na odjazd' : 'Waiting for departure';
                                  statusColorClass = 'text-amber-500 font-semibold';
                                } else if (currentVehicleData.delayMinutes > 0) {
                                  statusWord = language === 'pl' ? `+${currentVehicleData.delayMinutes} min` : `+${currentVehicleData.delayMinutes} min`;
                                  statusColorClass = isLightUi ? 'text-red-600 font-bold' : 'text-red-500 font-bold';
                                } else if (currentVehicleData.delayMinutes < 0) {
                                  const minsAhead = Math.abs(currentVehicleData.delayMinutes);
                                  statusWord = language === 'pl' ? `-${minsAhead} min` : `-${minsAhead} min`;
                                  statusColorClass = isLightUi ? 'text-sky-600 font-semibold' : 'text-sky-400 font-semibold';
                                } else if (currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline || currentVehicleData.delayMinutes === undefined || currentVehicleData.delayMinutes === null) {
                                  statusWord = language === 'pl' ? 'Brak danych o opóźnieniu' : 'No delay data';
                                  statusColorClass = isLightUi ? 'text-slate-500 font-semibold' : 'text-zinc-400 font-semibold';
                                } else {
                                  statusWord = language === 'pl' ? 'Planowo' : 'On time';
                                  statusColorClass = isLightUi ? 'text-emerald-600 font-semibold' : 'text-emerald-400 font-semibold';
                                }

                                return (
                                  <div 
                                    key={`${stop.id}-${origIdx}`} 
                                    id={isCurrent ? `veh-stop-${currentVehicleData.id}-active` : undefined}
                                    data-stop-id={stop.id}
                                    className={`relative flex flex-col items-center justify-center shrink-0 w-[180px] text-center group cursor-pointer py-1.5 px-1.5 transition-all duration-300 snap-center snap-always rounded-2xl border ${
                                      isCurrent 
                                        ? (isLightUi ? 'shadow-sm border-indigo-200/50' : 'shadow-md border-white/15')
                                        : isFocusedStop 
                                          ? (isLightUi ? 'bg-slate-150 border-slate-300 shadow-sm' : 'bg-white/10 border-white/25 shadow-md') 
                                          : 'border-transparent ' + (isLightUi ? 'hover:bg-slate-50/50' : 'hover:bg-white/4')
                                    }`}
                                    style={(() => {
                                      let itemCol = lineCol;
                                      if (currentVehicleData.delayMinutes < 0) {
                                        itemCol = isLightUi ? '#0284c7' : '#38bdf8'; // Sky blue / light blue
                                      }
                                      const rowZIndex = activeSegmentIndex === origIdx ? 15 : (isCurrent ? 10 : 1);
                                      if (isCurrent && !isLightUi) {
                                        return { backgroundColor: `${itemCol}25`, borderColor: `${itemCol}40`, zIndex: rowZIndex };
                                      }
                                      if (isCurrent && isLightUi) {
                                        return { backgroundColor: `${itemCol}12`, borderColor: `${itemCol}30`, zIndex: rowZIndex };
                                      }
                                      if (isFocusedStop && !isLightUi) {
                                        return { backgroundColor: `${itemCol}15`, borderColor: `${itemCol}35`, zIndex: rowZIndex };
                                      }
                                      if (isFocusedStop && isLightUi) {
                                        return { backgroundColor: `${itemCol}08`, borderColor: `${itemCol}20`, zIndex: rowZIndex };
                                      }
                                      return { zIndex: rowZIndex };
                                    })()}
                                    onClick={() => {
                                      userClickedStopRef.current = true;
                                      setScrolledStopId(scrolledStopId === stop.id ? null : stop.id);
                                      setFollowing(false);
                                      if (mapRef.current) {
                                        const targetZoom = Math.max(mapRef.current.getZoom(), 15);
                                        const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, panelHeight / 2, targetZoom);
                                        safeFlyTo(offsetCoords, targetZoom);
                                      }
                                    }}
                                  >
                                    {/* 1. Countdown ETA on top */}
                                    <div className="h-5 flex items-center justify-center select-none mb-1">
                                      {etaLabel && (
                                        <span 
                                          className={`text-[10px] font-black tracking-wider uppercase ${
                                            isCurrent 
                                              ? 'animate-pulse'
                                              : ''
                                          }`}
                                          style={{ 
                                            color: origIdx === lastPublicIndex 
                                              ? '#fbbf24' 
                                              : activeDelayHex,
                                            textDecoration: origIdx === lastPublicIndex ? 'underline' : undefined
                                          }}
                                        >
                                          {etaLabel}
                                        </span>
                                      )}
                                    </div>

                                    {/* 2. Horizontal timeline segments behind the node */}
                                    <div 
                                      className="absolute h-2 top-[47px]"
                                      style={{ 
                                        left: origIdx === 0 ? '50%' : '-1px', 
                                        right: origIdx === stopsList.length - 1 ? '50%' : '-1px',
                                        backgroundColor: lineCol,
                                        opacity: 1
                                      }}
                                    />

                                    {/* 3. Node Icon/Circle */}
                                    <div className="h-9 flex items-center justify-center z-10 relative">
                                      <div 
                                        className={`w-6 h-6 rounded-full shrink-0 z-10 shadow-sm border-2 flex items-center justify-center font-extrabold transition-all duration-300 ${
                                          isCurrent 
                                            ? 'ring-4 ring-indigo-500/25 scale-110' 
                                            : 'border-black'
                                        }`}
                                        style={{ 
                                          backgroundColor: origIdx === stopsList.length - 1 ? lineCol : '#ffffff', 
                                          color: origIdx === stopsList.length - 1 ? '#ffffff' : (isCurrent ? lineCol : '#000000'),
                                          borderColor: origIdx === stopsList.length - 1 ? lineCol : (isCurrent ? lineCol : '#000000')
                                        }}
                                      >
                                        {isCurrent && (
                                          <div 
                                            className="absolute inset-0 rounded-full animate-ping opacity-25"
                                            style={{ backgroundColor: lineCol, transform: 'scale(1.4)' }}
                                          />
                                        )}
                                        <span className="text-[10px] font-mono font-bold relative z-10">
                                          {origIdx + 1}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Moving Vehicle Badge floating along the horizontal timeline segment */}
                                    {activeSegmentIndex === origIdx && (
                                      <div 
                                        className="absolute z-20 w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-md border-2 border-white"
                                        style={{ 
                                          backgroundColor: lineCol,
                                          left: `calc(50% + ${activeSegmentProgress * 100}%)`,
                                          top: '47px',
                                          transform: 'translate(-50%, -50%)',
                                        }}
                                      >
                                        {currentVehicleData.type === 'train' || currentVehicleData.carrier === 'ČD' ? (
                                          <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" />
                                          </svg>
                                        ) : currentVehicleData.type === 'tram' ? (
                                          <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                                          </svg>
                                        ) : (
                                          <i className="fa-solid fa-bus-simple text-[9.5px] text-white"></i>
                                        )}
                                      </div>
                                    )}

                                    {/* 4. Time element */}
                                    <div className="h-4 flex items-center justify-center font-mono text-[11px] mt-1.5 select-none leading-none">
                                      {isDeparted && hideDepartedDelay ? (
                                        <div className="flex flex-col items-center leading-none opacity-70">
                                          <span className={`font-bold text-[11.5px] leading-none ${isLightUi ? 'text-slate-600' : 'text-slate-400'}`}>
                                            {schedHH}:{schedMM}
                                          </span>
                                        </div>
                                      ) : (
                                        <div className={`flex flex-col items-center leading-none ${isDeparted ? 'opacity-70' : ''}`}>
                                          {currentVehicleData.delayMinutes !== 0 && (
                                            <span className={`line-through opacity-60 font-normal text-[9.5px] leading-none mb-0.5 ${isLightUi ? 'text-slate-450' : 'text-slate-500'}`}>{schedHH}:{schedMM}</span>
                                          )}
                                          <span 
                                            className="font-mono font-black text-[11.5px] leading-none"
                                            style={origIdx === lastPublicIndex 
                                              ? { color: '#fbbf24', textDecoration: 'underline' } 
                                              : { color: activeDelayHex }
                                            }
                                          >
                                            {actualHH}:{actualMM}
                                          </span>
                                        </div>
                                      )}
                                    </div>

                                    {/* 5. Stop Name */}
                                    <div className="mt-2 text-center h-8 flex flex-col items-center justify-start max-w-[125px] px-1 overflow-hidden">
                                      <h4 className={`text-[11.5px] leading-tight line-clamp-2 transition-colors duration-300 ${
                                        isDeparted 
                                          ? (isLightUi ? 'text-slate-400 font-normal text-[11px]' : 'text-slate-500 font-normal text-[11px]') 
                                          : isCurrent 
                                            ? (isLightUi ? 'text-slate-950 font-bold text-[12px]' : 'text-white font-bold text-[12px]') 
                                            : isFocusedStop
                                              ? (isLightUi ? 'text-indigo-600 font-semibold' : 'text-indigo-400 font-semibold')
                                              : (isLightUi ? 'text-slate-700 group-hover:text-slate-900 font-medium' : 'text-slate-300 group-hover:text-indigo-200 font-medium')
                                      }`}>
                                        {!hideStopNamesInRoutePanel && (
                                          <span className="line-clamp-2 flex items-center justify-center gap-1">
                                            {(origIdx === 0 || statusWord === (language === 'pl' ? 'Oczekiwanie na odjazd' : 'Waiting') || statusWord === 'Oczekiwanie na odjazd' || statusWord === 'Waiting') && (
                                              <svg className="w-3.5 h-3.5 shrink-0 fill-current text-red-500" viewBox="0 0 24 24">
                                                <path d="M7 11v2h10v-2zm5-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8" />
                                              </svg>
                                            )}
                                            {isStopOnDemand(stop, currentVehicleData?.lineId || selectedVehicle?.lineId || selectedCourse?.routeId) && <PulsingHandIcon className="w-3.5 h-3.5" />}
                                            {stop.name}
                                            {shouldDisplayStopCode(stop.stopCode) ? ` ${stop.stopCode}` : ''}
                                          </span>
                                        )}
                                      </h4>
                                    </div>

                                    {/* 6. Status Word */}
                                    <div className="h-4 flex items-center justify-center mt-1 text-[9.5px] select-none leading-none max-w-[125px] px-0.5 text-center">
                                      <span className={`flex items-center justify-center gap-0.5 ${statusColorClass} line-clamp-2 leading-none ${
                                        statusWord === (language === 'pl' ? 'Odjechał' : 'Departed') || 
                                        statusWord.toLowerCase().includes('opóźnion') || 
                                        statusWord.toLowerCase().includes('delay') || 
                                        statusWord.toLowerCase().includes('przed czasem') || 
                                        statusWord.toLowerCase().includes('ahead') ||
                                        statusWord.includes('+') || statusWord.includes('-')
                                          ? 'font-medium' 
                                          : 'font-bold'
                                      }`}>
                                        {(currentVehicleData.id === 'offline-course' || (currentVehicleData as any).isOffline) && !isDeparted && stop.name !== 'Niedostępny dla podróżnych' && origIdx !== lastPublicIndex && (
                                          <svg className="w-2.5 h-2.5 shrink-0 text-slate-400 dark:text-zinc-500" viewBox="0 0 24 24" style={{ overflow: 'visible' }}>
                                            <path fill="currentColor" d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4m8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7" />
                                            <line x1="3" y1="21" x2="21" y2="3" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
                                          </svg>
                                        )}
                                        <span>{statusWord}</span>
                                      </span>
                                    </div>

                                    {(stop.platform || stop.track) && (
                                      <div className="flex items-center justify-center gap-1 mt-0.5 flex-wrap">
                                        {stop.platform && (
                                          <span className="text-[8.5px] font-bold font-mono px-1 py-0.2 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                                            {stop.platform.startsWith('Peron') ? stop.platform : `P${stop.platform}`}
                                          </span>
                                        )}
                                        {stop.track && (
                                          <span className="text-[8.5px] font-bold font-mono px-1 py-0.2 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                            {stop.track.startsWith('Tor') ? stop.track : `T${stop.track}`}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ) : vehicleSubPage === 'info' ? (
                    <motion.div
                      key="info"
                      custom={true}
                      variants={{
                        enter: (isInfo: boolean) => ({
                          x: isInfo ? '100%' : '-100%',
                          opacity: 0
                        }),
                        center: {
                          x: 0,
                          opacity: 1
                        },
                        exit: (isInfo: boolean) => ({
                          x: isInfo ? '-100%' : '100%',
                          opacity: 0
                        })
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      className="absolute inset-0 flex flex-col"
                    >
                      <div className="overflow-y-auto pr-1.5 custom-scrollbar py-1 text-xs flex flex-col gap-3 flex-1">
                        {(() => {
                          const enriched = getEnrichedSpecs(currentVehicleData, firebasePhotos, dummyVehicleInfo, vehicleConfigs);
                          const e = vehicleInfoEmojis || DEFAULT_VEHICLE_INFO_EMOJIS;
                          return (
                            <div className="flex flex-col gap-2.5 text-left select-text pl-0.5 pr-0.5 pb-4">
                              {/* Vehicle Photos Gallery */}
                              {enriched.photos && enriched.photos.length > 0 && (
                                <div className="flex flex-col gap-2 mb-2">
                                  <div 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      safeOpenFullscreenPhoto({
                                        url: enriched.photos[0].url,
                                        title: enriched.brand ? `${enriched.brand} ${enriched.model} (#${enriched.sideNumber})` : `Pojazd #${enriched.sideNumber}`,
                                        copyright: enriched.photos[0].copyright
                                      });
                                    }}
                                    className="overflow-hidden rounded-2xl border border-slate-700/60 aspect-video relative group select-none shrink-0 shadow-lg bg-black/40 cursor-pointer"
                                  >
                                    <img 
                                      src={enriched.photos[0].url} 
                                      alt={`${enriched.brand} ${enriched.model}`}
                                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                      referrerPolicy="no-referrer"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 opacity-70 group-hover:opacity-40 transition-opacity pointer-events-none" />
                                    <div className="absolute top-2 left-2.5 text-[10px] font-black uppercase tracking-wider text-white/95 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/15 shadow-md flex items-center gap-1.5 select-none pointer-events-none">
                                      <span>{!enriched.brand ? `Pojazd #${enriched.sideNumber}` : `${enriched.brand} ${enriched.model}`}</span>
                                    </div>
                                    <div className="absolute top-2 right-2 bg-black/75 backdrop-blur-md text-white p-1.5 rounded-lg border border-white/20 shadow-md opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-[10px] font-bold">
                                      <Maximize2 className="w-3.5 h-3.5" />
                                      <span>Powiększ</span>
                                    </div>
                                    {enriched.hasFirebasePhoto && (
                                      <div className="hidden">
                                        {null}
                                        {null}
                                      </div>
                                    )}
                                    {enriched.photos[0].copyright && (
                                      <div className="absolute bottom-2 right-2 text-[10px] font-bold text-white/95 bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/20 shadow-md flex items-center gap-1 select-none pointer-events-none drop-shadow-md">
                                        <span>© {enriched.photos[0].copyright}</span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Thumbnails if multiple photos */}
                                  {enriched.photos.length > 1 && (
                                    <div className="flex items-center gap-2 overflow-x-auto pb-1 px-0.5">
                                      {enriched.photos.map((photoObj: any, pIdx: number) => (
                                        <div
                                          key={pIdx}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            safeOpenFullscreenPhoto({
                                              url: photoObj.url,
                                              title: enriched.brand ? `${enriched.brand} ${enriched.model} - Zdjęcie #${pIdx + 1}` : `Pojazd #${enriched.sideNumber} - Zdjęcie #${pIdx + 1}`,
                                              copyright: photoObj.copyright
                                            });
                                          }}
                                          className="w-20 h-14 rounded-xl overflow-hidden border border-slate-700/60 bg-black shrink-0 relative cursor-pointer group hover:border-amber-400 transition-all shadow-sm"
                                        >
                                          <img src={photoObj.url} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300" referrerPolicy="no-referrer" />
                                          {photoObj.copyright && (
                                            <div className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] font-bold text-white text-center truncate px-1 py-0.5">
                                              © {photoObj.copyright}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Header Side Number (Only for real non-dummy vehicles) */}
                              {(!selectedVehicle?.isDummy && !enriched.isDummyMatch) && (
                                <div className={`flex items-center justify-between p-3.5 rounded-2xl border ${
                                  isLt2026
                                    ? 'bg-[#3a1c0b]/90 border-amber-800/60 text-amber-100 shadow-[0_0_15px_rgba(139,69,19,0.3)]'
                                    : isLightUi 
                                      ? 'bg-slate-100/90 border-slate-200 text-slate-900' 
                                      : 'bg-slate-800/60 border-slate-700/60 text-white'
                                }`}>
                                  <div className="flex items-center gap-3">
                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                                      isLt2026
                                        ? 'bg-[#251207] text-amber-400 border border-amber-800/60'
                                        : isLightUi ? 'bg-white text-slate-950 border border-slate-200/90' : 'bg-slate-700/80 text-amber-400 border border-slate-600/60'
                                    }`}>
                                      {renderEmojiOrSvg(e.headerNumber, '🔢', `w-5.5 h-5.5 sm:w-6 sm:h-6 inline-block ${isLt2026 ? 'text-amber-400' : isLightUi ? 'text-slate-950 fill-slate-950 stroke-slate-950' : 'text-amber-400'}`)}
                                    </div>
                                    <span className={`text-base font-bold ${isLt2026 ? 'text-amber-100' : isLightUi ? 'text-slate-700' : 'text-slate-200'}`}>
                                      Numer taborowy
                                    </span>
                                  </div>
                                  <span className="text-lg font-black font-mono tracking-wide px-3 py-1 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/30">
                                    #{enriched.sideNumber}
                                  </span>
                                </div>
                              )}

                              {/* Ciekawostki & Opis taboru */}
                              {(enriched.trivia || enriched.description) && (
                                <div className={`p-4 rounded-2xl border transition-all ${
                                  isLt2026
                                    ? 'bg-[#3a1c0b]/90 border-amber-800/60 text-amber-100 shadow-[0_0_15px_rgba(139,69,19,0.3)]'
                                    : isLightUi 
                                      ? 'bg-amber-50/90 border-amber-200/80 text-amber-950' 
                                      : 'bg-amber-950/30 border-amber-800/40 text-amber-100'
                                }`}>
                                  <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2">
                                    <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
                                    <span>Ciekawostki i informacje o pojeździe</span>
                                  </div>
                                  {enriched.trivia && (
                                    <p className="text-xs font-medium leading-relaxed whitespace-pre-wrap">
                                      {enriched.trivia}
                                    </p>
                                  )}
                                  {enriched.description && (
                                    <p className="text-xs font-normal opacity-85 mt-2 pt-2 border-t border-amber-500/20 leading-relaxed whitespace-pre-wrap">
                                      {enriched.description}
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Dane techniczne Header */}
                              <div className="text-base font-black uppercase tracking-wider text-indigo-400 mt-3 px-1 flex items-center gap-2">
                                <span className="w-2 h-5 rounded-full bg-indigo-500 inline-block" />
                                <span>Dane techniczne</span>
                              </div>

                              {(() => {
                                const renderSpecRow = (
                                  iconVal: string | null | undefined,
                                  fallbackEmoji: string,
                                  label: string,
                                  val: string | number | undefined,
                                  customValueClass?: string
                                ) => {
                                  if (val === undefined || val === null || val === '') return null;
                                  return (
                                    <div className={`flex items-center gap-3.5 p-3 rounded-2xl border transition-all ${
                                      isLt2026
                                        ? 'bg-[#3a1c0b]/80 hover:bg-[#4a240e] border-amber-800/50 shadow-sm'
                                        : isLightUi 
                                          ? 'bg-slate-50 hover:bg-slate-100/80 border-slate-200/80' 
                                          : 'bg-slate-800/40 hover:bg-slate-800/70 border-slate-700/30'
                                    }`}>
                                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                                        isLt2026
                                          ? 'bg-[#251207] text-amber-300 border border-amber-800/60'
                                          : isLightUi ? 'bg-white text-slate-950 border border-slate-200/90' : 'bg-slate-800/90 text-slate-100 border border-slate-700/60'
                                      }`}>
                                        {renderEmojiOrSvg(iconVal, fallbackEmoji, `w-5.5 h-5.5 sm:w-6 sm:h-6 inline-block ${
                                          isLt2026 ? 'text-amber-300 fill-amber-300' : (isLightUi ? 'text-slate-950 fill-slate-950 stroke-slate-950' : 'text-slate-100')
                                        }`)}
                                      </div>
                                      <div className="flex flex-col text-left min-w-0 flex-1">
                                        <span className={`text-xs sm:text-sm font-semibold leading-tight ${
                                          isLt2026 ? 'text-amber-200/70' : (isLightUi ? 'text-slate-500' : 'text-slate-400')
                                        }`}>
                                          {label}
                                        </span>
                                        <span className={`text-base sm:text-lg font-bold leading-snug truncate ${
                                          customValueClass || (isLt2026 ? 'text-amber-100 font-bold' : (isLightUi ? 'text-slate-900' : 'text-white'))
                                        }`}>
                                          {val}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                };

                                return (
                                  <>
                                    {enriched.patron && renderSpecRow(null, '🎖️', 'Patron pojazdu', enriched.patron, 'text-amber-500 font-black')}
                                    {renderSpecRow(e.vehicleType, currentVehicleData.type === 'train' ? '<svg class="w-4 h-4 inline-block fill-current" viewBox="0 0 24 24"><path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" /></svg>' : '🚋', 'Typ i charakterystyka', [enriched.typeName, enriched.vehicleCharacteristics].filter(Boolean).join(' • '))}
                                    {renderSpecRow(e.brand, '🏭', 'Marka pojazdu', enriched.brand)}
                                    {renderSpecRow(e.model, '🚘', 'Model pojazdu', enriched.model)}
                                    {Boolean(enriched.year && enriched.year > 0) && renderSpecRow(e.year, '📅', 'Rok produkcji', enriched.year)}
                                    {renderSpecRow(e.carrier, '🏢', 'Przewoźnik', enriched.carrier)}
                                    {enriched.driveType && renderSpecRow(null, '⚡', 'Napęd', enriched.driveType)}
                                    {enriched.length && renderSpecRow(null, '📏', 'Długość pojazdu', `${enriched.length} m`)}
                                    {enriched.passengersDoors && renderSpecRow(null, '🚪', 'Liczba drzwi', `${enriched.passengersDoors} drzwi`)}
                                    {enriched.seats !== undefined && renderSpecRow(null, '💺', 'Miejsca siedzące', `${enriched.seats}`)}
                                    {enriched.standingPlaces !== undefined && renderSpecRow(null, '🧍', 'Miejsca stojące', `${enriched.standingPlaces}`)}
                                    {(enriched.seats !== undefined && enriched.standingPlaces !== undefined) && renderSpecRow(null, '👥', 'Pojemność całkowita', `${enriched.seats + enriched.standingPlaces} pasażerów`)}
                                    {enriched.floorHeight && renderSpecRow(e.floor, '♿', 'Wysokość podłogi', enriched.floorHeight, enriched.hasLowFloor ? 'text-emerald-400' : undefined)}
                                    {enriched.hasAc !== undefined && renderSpecRow(e.ac, '❄️', 'Klimatyzacja', enriched.hasAc ? 'Tak' : 'Brak', enriched.hasAc ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.monitoring !== undefined && renderSpecRow(null, '📹', 'Monitoring / Kamery', enriched.monitoring ? 'Tak' : 'Brak', enriched.monitoring ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.internalMonitor !== undefined && renderSpecRow(null, '📺', 'Monitory wewnętrzne', enriched.internalMonitor ? 'Tak' : 'Brak', enriched.internalMonitor ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.kneelingMechanism !== undefined && renderSpecRow(null, '🧎', 'System przyklęku', enriched.kneelingMechanism ? 'Tak' : 'Brak', enriched.kneelingMechanism ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.wheelchairsRamp !== undefined && renderSpecRow(null, '♿', 'Rampa dla wózków', enriched.wheelchairsRamp ? 'Tak' : 'Brak', enriched.wheelchairsRamp ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.usb !== undefined && renderSpecRow(null, '🔌', 'Porty USB', enriched.usb ? 'Tak' : 'Brak', enriched.usb ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.voiceAnnouncements !== undefined && renderSpecRow(null, '📢', 'Zapowiedzi głosowe', enriched.voiceAnnouncements ? 'Tak' : 'Brak', enriched.voiceAnnouncements ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.ticketMachine !== undefined && renderSpecRow(null, '🎟️', 'Biletomat w pojeździe', enriched.ticketMachine ? 'Tak' : 'Brak', enriched.ticketMachine ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.aed !== undefined && renderSpecRow(null, '🫀', 'Defibrylator AED', enriched.aed ? 'Tak' : 'Brak', enriched.aed ? 'text-emerald-400' : 'text-slate-400')}
                                    {enriched.bikeHolders !== undefined && renderSpecRow(null, '🚲', 'Uchwyty na rowery', enriched.bikeHolders > 0 ? `Tak (${enriched.bikeHolders})` : 'Brak', enriched.bikeHolders > 0 ? 'text-emerald-400' : 'text-slate-400')}
                                    {(enriched.type !== 'bus' && enriched.type !== 'autobus' && String(enriched.typeName || '').toLowerCase() !== 'autobus' && enriched.bidirectional !== undefined) && renderSpecRow(null, '↔️', 'Dwukierunkowy', enriched.bidirectional ? 'Tak' : 'Nie')}
                                    {enriched.url && (
                                      <a 
                                        href={enriched.url} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-center gap-2 p-3.5 mt-1.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md active:scale-98"
                                      >
                                        <ExternalLink className="w-4 h-4" />
                                        <span>{enriched.externalDatabaseName ? `Zobacz pojazd w bazie ${enriched.externalDatabaseName}` : (enriched.url && enriched.url.includes("seznam-autobusu.cz") ? "Zobacz pojazd w bazie seznam-autobusu.cz" : "Zobacz pojazd w bazie przewoźnika")}</span>
                                      </a>
                                    )}
                                  </>
                                );
                              })()}

                              {/* Technical disclaimer note */}
                              <p className={`text-xs italic mt-2 px-1 leading-relaxed ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                                Informacje o wyposażeniu dotyczą specyfikacji technicznej pojazdu. Faktyczna dostępność niektórych funkcji zależy od operacji i stanu technicznego.
                              </p>
                            </div>
                          );
                        })()}
                      </div>
                    </motion.div>
                  ) : vehicleSubPage === 'timetable' ? (
                    <motion.div
                      key="timetable"
                      custom={true}
                      variants={{
                        enter: {
                          x: '100%',
                          opacity: 0
                        },
                        center: {
                          x: 0,
                          opacity: 1
                        },
                        exit: {
                          x: '100%',
                          opacity: 0
                        }
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      className="absolute inset-0 flex flex-col"
                    >
                      <div className="flex-1 flex flex-col p-4 overflow-hidden gap-3.5">
                        {/* Header with back button, stop name and route badge */}
                        <div className="flex items-center justify-between border-b border-slate-500/10 pb-2.5 shrink-0">
                          <button
                            onClick={() => setVehicleSubPage('route')}
                            className={`flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
                              isLightUi 
                                ? 'text-slate-600 hover:text-slate-900' 
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            <ArrowLeft className="h-4 w-4" />
                            <span>{language === 'pl' ? 'Powrót' : 'Back'}</span>
                          </button>
                          
                          <div className="flex flex-col items-end text-right min-w-0 flex-1 px-3">
                            <span className={`text-[13px] font-black leading-tight truncate ${isLightUi ? 'text-slate-900' : 'text-white'}`}>
                              {timetableStop?.name}
                            </span>
                          </div>

                          {/* Route Badge */}
                          {(() => {
                            const isNight = isNightLine(selectedVehicle?.lineId || '');
                            const rawColor = getCustomLineColor(selectedVehicle?.lineId || '');
                            const lineColor = isNight ? (customNight || (isLightUi ? '#000000' : '#818cf8')) : (rawColor || '#bd202e');
                            return (
                              <div 
                                className="h-7 px-2.5 rounded-lg flex items-center gap-1 text-white shrink-0 font-black text-xs border border-white/20 shadow-sm"
                                style={{ backgroundColor: lineColor }}
                              >
                                {selectedVehicle?.type === 'tram' ? '🚋' : '🚌'}
                                <span>{selectedVehicle?.lineId}</span>
                              </div>
                            );
                          })()}
                        </div>

                        {/* Date / Day Type Tabs */}
                        <div className="grid grid-cols-3 gap-2 p-1 bg-slate-950/40 border border-slate-800/40 rounded-2xl shrink-0">
                          <button
                            onClick={() => setTimetableDayTab('weekday')}
                            className={`py-2 text-[11px] font-black rounded-xl transition-all cursor-pointer text-center ${
                              timetableDayTab === 'weekday'
                                ? 'text-white shadow-md'
                                : `${isLightUi ? 'text-slate-500 hover:text-slate-800' : 'text-zinc-400 hover:text-white'}`
                            }`}
                            style={timetableDayTab === 'weekday' ? { backgroundColor: '#22c55e' } : {}}
                          >
                            {language === 'pl' ? 'Dni powszednie' : 'Weekdays'}
                          </button>
                          <button
                            onClick={() => setTimetableDayTab('saturday')}
                            className={`py-2 text-[11px] font-black rounded-xl transition-all cursor-pointer text-center ${
                              timetableDayTab === 'saturday'
                                ? 'text-white shadow-md'
                                : `${isLightUi ? 'text-slate-500 hover:text-slate-800' : 'text-zinc-400 hover:text-white'}`
                            }`}
                            style={timetableDayTab === 'saturday' ? { backgroundColor: '#3b82f6' } : {}}
                          >
                            {language === 'pl' ? 'Soboty' : 'Saturdays'}
                          </button>
                          <button
                            onClick={() => setTimetableDayTab('sunday')}
                            className={`py-2 text-[11px] font-black rounded-xl transition-all cursor-pointer text-center ${
                              timetableDayTab === 'sunday'
                                ? 'text-white shadow-md'
                                : `${isLightUi ? 'text-slate-500 hover:text-slate-800' : 'text-zinc-400 hover:text-white'}`
                            }`}
                            style={timetableDayTab === 'sunday' ? { backgroundColor: '#ef4444' } : {}}
                          >
                            {language === 'pl' ? 'Niedziele i św.' : 'Sundays'}
                          </button>
                        </div>



                        {/* Timetable grid list */}
                        <div className="flex-1 min-h-0 flex flex-col relative w-full overflow-hidden">
                          {isLoadingRealTimetable ? (
                            <div className="flex-1 flex flex-col items-center justify-center py-8 gap-3 border border-dashed border-indigo-500/20 rounded-2xl bg-indigo-500/5 select-none">
                              <RefreshCw className="h-6 w-6 text-indigo-500 animate-spin" />
                              <span className="text-xs font-black text-indigo-500 tracking-wider uppercase">
                                {language === 'pl' ? 'POBIERANIE ROZKŁADU...' : 'FETCHING TIMETABLE...'}
                              </span>
                            </div>
                          ) : !timetableGrid ? (
                            <div className="flex-1 flex flex-col items-center justify-center py-8 text-slate-500 text-xs font-bold">
                              {language === 'pl' ? 'Brak rozkładu dla tego przystanku' : 'No timetable available for this stop'}
                            </div>
                          ) : (() => {
                            const now = getLocalTime();
                            const currentHour = now.getHours();
                            const currentMinute = now.getMinutes();
                            const dayMinutesCurrent = currentHour * 60 + currentMinute;

                            let closestHour = -1;
                            let closestMin = -1;
                            let minDiff = Infinity;

                            const activeTabTimes = timetableGrid[timetableDayTab] || [];

                            activeTabTimes.forEach(({ hour, minutes }) => {
                              minutes.forEach((m) => {
                                const depMinutes = hour * 60 + m;
                                let diff = depMinutes - dayMinutesCurrent;
                                if (diff < 0) {
                                  diff += 1440; // Wrap around to next day
                                }
                                if (diff < minDiff) {
                                  minDiff = diff;
                                  closestHour = hour;
                                  closestMin = m;
                                }
                              });
                            });

                            const activeTabColor = timetableDayTab === 'weekday'
                              ? '#22c55e'
                              : timetableDayTab === 'saturday'
                                ? '#3b82f6'
                                : '#ef4444';

                            return (
                              <div className="flex-1 overflow-y-auto max-h-full custom-scrollbar space-y-4 pr-1 text-left flex flex-col">
                                <div className={`grid grid-cols-1 divide-y rounded-xl overflow-hidden shrink-0 ${
                                  isLightUi 
                                    ? 'divide-slate-200 border border-slate-200 bg-slate-50/50' 
                                    : 'divide-zinc-800 border border-zinc-800 bg-zinc-950/40'
                                }`}>
                                  {activeTabTimes.map(({ hour, minutes }) => (
                                    <div 
                                      key={hour} 
                                      className={`flex items-stretch min-h-[44px] ${
                                        isLightUi ? 'border-b border-slate-200/40' : 'border-b border-zinc-800/40'
                                      } last:border-0`}
                                    >
                                      {/* Hour Column */}
                                      <div className={`w-12 border-r flex items-center justify-center shrink-0 ${
                                        isLightUi 
                                          ? 'bg-slate-100/60 border-slate-200 text-slate-600' 
                                          : 'bg-zinc-900/60 border-zinc-800 text-zinc-400'
                                      }`}>
                                        <span className="font-black font-mono text-[14px]">{String(hour).padStart(2, '0')}</span>
                                      </div>
                                      
                                      {/* Minutes Column */}
                                      <div className="flex-1 flex flex-wrap gap-2 px-4 py-2">
                                        {minutes.length === 0 ? (
                                          <span className="text-zinc-500 text-xs font-normal font-sans italic">—</span>
                                        ) : (
                                          minutes.map((m, mIdx) => {
                                            const isClosest = hour === closestHour && m === closestMin;
                                            const destination = selectedVehicle?.direction || 'Jelitkowo';
                                            const brigadeStr = selectedVehicle?.brigade || '2-01';
                                            const suffix = `(${getShortDest(destination)}/${brigadeStr})`;

                                            return (
                                              <span 
                                                key={mIdx} 
                                                className={`inline-flex items-center px-1.5 py-0.5 rounded transition-all ${
                                                  isClosest 
                                                    ? 'border-2 text-white font-black scale-105 shadow-sm' 
                                                    : `${isLightUi ? 'text-slate-800 font-medium hover:bg-slate-100' : 'text-zinc-300 font-medium hover:bg-white/5'}`
                                                }`}
                                                style={isClosest ? { 
                                                  borderColor: activeTabColor, 
                                                  backgroundColor: `${activeTabColor}20`, 
                                                  color: isLightUi ? activeTabColor : '#ffffff' 
                                                } : {}}
                                              >
                                                <span className="font-mono text-sm font-bold">{String(m).padStart(2, '0')}</span>
                                                <span className={`text-[9.5px] font-sans ml-1 font-normal ${isLightUi ? 'text-slate-500' : 'text-zinc-500'}`}>{suffix}</span>
                                              </span>
                                            );
                                          })
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* Footer warning legend */}
                                <div className={`border-t pt-3 mt-auto text-[10px] font-medium leading-relaxed flex items-center justify-between ${
                                  isLightUi ? 'border-slate-200 text-slate-500' : 'border-zinc-850 text-zinc-500'
                                }`}>
                                  <span>* {language === 'pl' ? 'Czas orientacyjny' : 'Estimated times'}.</span>
                                  <span className="flex items-center gap-1.5">
                                    <span 
                                      className="inline-block w-3 h-3 rounded border-2"
                                      style={{ borderColor: activeTabColor, backgroundColor: `${activeTabColor}20` }}
                                    />
                                    <span>{language === 'pl' ? 'Najbliższy odjazd' : 'Closest departure'}</span>
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </motion.div>
                  ) : vehicleSubPage === 'brigade' ? (
                    <motion.div
                      key="brigade"
                      custom={true}
                      variants={{
                        enter: {
                          x: '100%',
                          opacity: 0
                        },
                        center: {
                          x: 0,
                          opacity: 1
                        },
                        exit: {
                          x: '-100%',
                          opacity: 0
                        }
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      className="absolute inset-0 flex flex-col"
                    >
                      {/* Date Selection list */}
                      {(() => {
                        const datesList = [];
                        for (let i = 0; i < 7; i++) {
                          const d = getLocalTime();
                          d.setDate(d.getDate() + i);
                          const yyyy = d.getFullYear();
                          const mm = String(d.getMonth() + 1).padStart(2, '0');
                          const dd = String(d.getDate()).padStart(2, '0');
                          datesList.push(`${yyyy}-${mm}-${dd}`);
                        }

                        const getFormattedDateLabel = (dateStr: string) => {
                          const d = new Date(dateStr);
                          const days = language === 'pl' 
                            ? ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota']
                            : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                          const dd = String(d.getDate()).padStart(2, '0');
                          const mm = String(d.getMonth() + 1).padStart(2, '0');
                          return {
                            dayName: days[d.getDay()],
                            dateLabel: `${dd}.${mm}.${d.getFullYear()}`
                          };
                        };

                        const currentMinutesNow = (() => {
                          const now = getLocalTime();
                          return now.getHours() * 60 + now.getMinutes();
                        })();

                        const isTodaySelected = (() => {
                          const now = getLocalTime();
                          const yyyy = now.getFullYear();
                          const mm = String(now.getMonth() + 1).padStart(2, '0');
                          const dd = String(now.getDate()).padStart(2, '0');
                          return selectedBrigadeDate === `${yyyy}-${mm}-${dd}`;
                        })();

                        const filteredBrigadeSchedule = (() => {
                          if (!brigadeSchedule) return [];
                          if (!hideArrivalsAtTerminalStops) return brigadeSchedule;
                          return brigadeSchedule.filter(course => {
                            const head = String(course.headsign || '').toLowerCase();
                            const end = String(course.endStop || '').toLowerCase();
                            if (head.includes('przyjazd') || head.includes('arrival') || end.includes('przyjazd') || end.includes('arrival')) {
                              return false;
                            }
                            return true;
                          });
                        })();

                        const activeCourseIdx = (isManualCourseSelected && selectedCourse)
                          ? filteredBrigadeSchedule.findIndex(c => String(c.tripId) === String(selectedCourse.tripId))
                          : getActiveCourseIndex(filteredBrigadeSchedule, selectedVehicle, currentMinutesNow);

                        const getNextDayOfWeek = (dayOfWeek: number) => {
                          const d = new Date();
                          const currentDay = d.getDay();
                          const distance = (dayOfWeek + 7 - currentDay) % 7;
                          d.setDate(d.getDate() + (distance === 0 && dayOfWeek !== currentDay ? 7 : distance));
                          const yyyy = d.getFullYear();
                          const mm = String(d.getMonth() + 1).padStart(2, '0');
                          const dd = String(d.getDate()).padStart(2, '0');
                          return `${yyyy}-${mm}-${dd}`;
                        };

                        const handlePrevBrigade = () => {
                          if (!selectedVehicle) return;
                          const currentBrigNum = parseInt(selectedVehicle.brigade || '1', 10);
                          const prevNum = currentBrigNum > 1 ? currentBrigNum - 1 : 12;
                          const padded = String(prevNum).padStart(2, '0');
                          setSelectedVehicle(prev => prev ? { ...prev, brigade: padded } : null);
                        };

                        const handleNextBrigade = () => {
                          if (!selectedVehicle) return;
                          const currentBrigNum = parseInt(selectedVehicle.brigade || '1', 10);
                          const nextNum = currentBrigNum < 12 ? currentBrigNum + 1 : 1;
                          const padded = String(nextNum).padStart(2, '0');
                          setSelectedVehicle(prev => prev ? { ...prev, brigade: padded } : null);
                        };

                        const handlePrevDate = () => {
                          const currentD = new Date(selectedBrigadeDate);
                          currentD.setDate(currentD.getDate() - 1);
                          const yyyy = currentD.getFullYear();
                          const mm = String(currentD.getMonth() + 1).padStart(2, '0');
                          const dd = String(currentD.getDate()).padStart(2, '0');
                          setSelectedBrigadeDate(`${yyyy}-${mm}-${dd}`);
                        };

                        const handleNextDate = () => {
                          const currentD = new Date(selectedBrigadeDate);
                          currentD.setDate(currentD.getDate() + 1);
                          const yyyy = currentD.getFullYear();
                          const mm = String(currentD.getMonth() + 1).padStart(2, '0');
                          const dd = String(currentD.getDate()).padStart(2, '0');
                          setSelectedBrigadeDate(`${yyyy}-${mm}-${dd}`);
                        };

                        const stats = (() => {
                          if (!filteredBrigadeSchedule || filteredBrigadeSchedule.length === 0) return null;

                          let totalDrivingMin = 0;
                          let totalBreakMin = 0;
                          let shortestCourse = Infinity;
                          let longestCourse = -Infinity;

                          filteredBrigadeSchedule.forEach((course, idx) => {
                            const [hS, mS] = course.startTime.split(':').map(Number);
                            const [hE, mE] = course.endTime.split(':').map(Number);
                            
                            let duration = (hE * 60 + mE) - (hS * 60 + mS);
                            if (duration < 0) duration += 24 * 60;

                            totalDrivingMin += duration;
                            if (duration < shortestCourse) shortestCourse = duration;
                            if (duration > longestCourse) longestCourse = duration;

                            const nextCourse = filteredBrigadeSchedule[idx + 1];
                            if (nextCourse) {
                              const [hSNext, mSNext] = nextCourse.startTime.split(':').map(Number);
                              let layover = (hSNext * 60 + mSNext) - (hE * 60 + mE);
                              if (layover < 0) layover += 24 * 60;
                              totalBreakMin += layover;
                            }
                          });

                          const firstCourse = filteredBrigadeSchedule[0];
                          const lastCourse = filteredBrigadeSchedule[filteredBrigadeSchedule.length - 1];
                          const [hStart, mStart] = firstCourse.startTime.split(':').map(Number);
                          const [hEnd, mEnd] = lastCourse.endTime.split(':').map(Number);
                          let totalSpanMin = (hEnd * 60 + mEnd) - (hStart * 60 + mStart);
                          if (totalSpanMin < 0) totalSpanMin += 24 * 60;

                          const formatHoursMins = (totalMin: number) => {
                            const h = Math.floor(totalMin / 60);
                            const m = totalMin % 60;
                            return h > 0 ? `${h}h ${m}m` : `${m}m`;
                          };

                          return {
                            courseCount: filteredBrigadeSchedule.length,
                            totalDriving: formatHoursMins(totalDrivingMin),
                            totalBreak: formatHoursMins(totalBreakMin),
                            serviceSpan: `${firstCourse.startTime} – ${lastCourse.endTime} (${formatHoursMins(totalSpanMin)})`,
                            shortestCourse: `${shortestCourse} min`,
                            longestCourse: `${longestCourse} min`
                          };
                        })();

                        return (
                          <div className="flex-1 flex flex-col min-h-0">


                            {/* Brigade Schedule list */}
                            <div 
                              ref={brigadeScrollContainerRef}
                              onScroll={(e) => {
                                brigadeScrollTopRef.current = e.currentTarget.scrollTop;
                                checkActiveCourseVisibility();
                                handleBrigadeInteraction();
                              }}
                              onTouchStart={handleBrigadeInteraction}
                              onWheel={handleBrigadeInteraction}
                              onMouseDown={handleBrigadeInteraction}
                              className="flex-1 overflow-y-auto pr-0.5 custom-scrollbar py-0.5 select-none"
                            >
                              {loadingBrigadeSchedule ? (
                                <div className="h-40 flex flex-col items-center justify-center gap-2.5">
                                  <div className="relative w-8 h-8">
                                    <div className={`absolute inset-0 rounded-full border-4 border-t-transparent animate-spin ${
                                      isLightUi ? 'border-slate-800' : 'border-indigo-500'
                                    }`} />
                                  </div>
                                  <span className={`text-[11px] font-black tracking-wider uppercase ${
                                    isLightUi ? 'text-slate-500' : 'text-slate-400'
                                  }`}>
                                    {language === 'pl' ? 'Ładowanie rozkładu brygady...' : 'Loading brigade schedule...'}
                                  </span>
                                </div>
                              ) : (filteredBrigadeSchedule.length === 0 || !selectedVehicle?.brigade) ? (
                                <div className={`h-48 flex flex-col items-center justify-center gap-2.5 text-center px-4 my-3 mx-2 rounded-2xl border ${
                                  isLt2026 
                                    ? 'bg-[#3a1c0b]/90 border-amber-800/60 text-amber-200 shadow-[0_0_15px_rgba(139,69,19,0.4)]' 
                                    : isLightUi 
                                      ? 'bg-slate-100/90 border-slate-200 text-slate-700' 
                                      : 'bg-zinc-900/90 border-zinc-800 text-zinc-300'
                                }`}>
                                  <span className="text-3xl">🚃</span>
                                  <span className={`text-xs font-black tracking-wide uppercase ${isLt2026 ? 'text-amber-300' : isLightUi ? 'text-slate-800' : 'text-slate-100'}`}>
                                    {language === 'pl' 
                                      ? (selectedVehicle?.isNoCourse || selectedVehicle?.statusState === 'brak_linii' ? 'Pojazd zjechał z trasy' : 'Nie znaleziono rozkładu brygadowego') 
                                      : 'No brigade schedule found'}
                                  </span>
                                  <span className={`text-[11px] font-medium max-w-[280px] leading-relaxed ${isLt2026 ? 'text-amber-200/80' : 'text-slate-400'}`}>
                                    {language === 'pl' 
                                      ? 'Brak aktywnego rozkładu brygadowego dla tego pojazdu. Pojazd nie wykonuje kursu pasażerskiego.' 
                                      : 'No active brigade schedule. Vehicle is off route or on technical run.'}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex flex-col gap-3 pb-6 font-sans">
                                  {(() => {
                                    // Pre-calculate delay propagation across courses in brigade schedule
                                    const courseDelays = new Array(filteredBrigadeSchedule.length).fill(0);
                                    if (isTodaySelected && selectedVehicle && typeof selectedVehicle.delayMinutes === "number" && selectedVehicle.delayMinutes > 0) {
                                      let runningDelay = selectedVehicle.delayMinutes;
                                      let startIndex = activeCourseIdx !== -1 ? activeCourseIdx : 0;
                                      if (startIndex > 0 && (selectedVehicle.statusState === "przerwa" || (selectedVehicle as any).isLayover)) {
                                        startIndex = startIndex - 1;
                                      }
                                      for (let i = Math.max(0, startIndex); i < filteredBrigadeSchedule.length; i++) {
                                        courseDelays[i] = runningDelay;
                                        const c = filteredBrigadeSchedule[i];
                                        const n = filteredBrigadeSchedule[i + 1];
                                        if (n) {
                                          const [hE, mE] = (c.endTime || "0:0").split(":").map(Number);
                                          const [hS, mS] = (n.startTime || "0:0").split(":").map(Number);
                                          const endMin = (isNaN(hE) ? 0 : hE) * 60 + (isNaN(mE) ? 0 : mE);
                                          let startMin = (isNaN(hS) ? 0 : hS) * 60 + (isNaN(mS) ? 0 : mS);
                                          if (startMin < endMin && endMin >= 22 * 60 && startMin <= 4 * 60) {
                                            startMin += 24 * 60;
                                          }
                                          const schedBreak = startMin >= endMin ? startMin - endMin : 0;
                                          const actualRem = schedBreak - runningDelay;
                                          if (actualRem < 0) {
                                            runningDelay = Math.abs(actualRem);
                                          } else {
                                            runningDelay = 0;
                                          }
                                        }
                                      }
                                    }

                                    return filteredBrigadeSchedule.map((course, idx) => {
                                      const isActive = idx === activeCourseIdx;
                                      const isPassed = idx < activeCourseIdx;
                                      const delayForThisCourse = courseDelays[idx] || 0;
                                    let courseStatusLabel = '';
                                    if (isActive) {
                                      const [hS, mS] = course.startTime.split(':').map(Number);
                                      const startMin = hS * 60 + mS;
                                      let nowMin = currentMinutesNow;
                                      if (nowMin < 180 && startMin > 21 * 60) {
                                        nowMin += 24 * 60;
                                      }
                                      const delay = selectedVehicle?.delayMinutes || 0;
                                      const actualStart = startMin + delay;
                                      if (nowMin >= actualStart) {
                                        courseStatusLabel = language === 'pl' ? 'aktualny kurs' : 'current';
                                      } else {
                                        courseStatusLabel = language === 'pl' ? 'najbliższy' : 'next';
                                      }
                                    }

                                    let breakMinutes = 0;
                                    const nextCourse = filteredBrigadeSchedule[idx + 1];
                                    if (nextCourse) {
                                      const [hE, mE] = course.endTime.split(':').map(Number);
                                      const [hS, mS] = nextCourse.startTime.split(':').map(Number);
                                      const endMin = (isNaN(hE) ? 0 : hE) * 60 + (isNaN(mE) ? 0 : mE);
                                      let startMin = (isNaN(hS) ? 0 : hS) * 60 + (isNaN(mS) ? 0 : mS);
                                      if (startMin < endMin && endMin >= 22 * 60 && startMin <= 4 * 60) {
                                        startMin += 24 * 60;
                                      }
                                      if (startMin >= endMin) {
                                        breakMinutes = startMin - endMin;
                                      } else {
                                        breakMinutes = 0;
                                      }
                                    }
                                    const actualBreak = breakMinutes - delayForThisCourse;

                                    // Dynamic calculation of course distance across all sequential stops
                                    const calcCourseDistance = (stopsList: any[]) => {
                                      if (!stopsList || stopsList.length < 2) return 0;
                                      let total = 0;
                                      const R = 6371e3; // metres
                                      for (let i = 0; i < stopsList.length - 1; i++) {
                                        const s1 = stopsList[i];
                                        const s2 = stopsList[i + 1];
                                        const lat1 = Number(s1?.lat);
                                        const lon1 = Number(s1?.lng !== undefined ? s1?.lng : (s1?.lon !== undefined ? s1?.lon : s1?.longitude));
                                        const lat2 = Number(s2?.lat);
                                        const lon2 = Number(s2?.lng !== undefined ? s2?.lng : (s2?.lon !== undefined ? s2?.lon : s2?.longitude));

                                        if (lat1 && lon1 && lat2 && lon2 && !isNaN(lat1) && !isNaN(lon1) && !isNaN(lat2) && !isNaN(lon2) && (lat1 !== 0 || lon1 !== 0)) {
                                          const dLat = ((lat2 - lat1) * Math.PI) / 180;
                                          const dLon = ((lon2 - lon1) * Math.PI) / 180;
                                          const l1 = (lat1 * Math.PI) / 180;
                                          const l2 = (lat2 * Math.PI) / 180;

                                          const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                                    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(l1) * Math.cos(l2);
                                          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                                          total += R * c * 1.15; // 1.15 multiplier for street curvature between stops
                                        }
                                      }
                                      return Math.round(total);
                                    };

                                    const calculatedFromStops = calcCourseDistance(course.stops);
                                    const courseDurationMinutes = (() => {
                                      if (!course.startTime || !course.endTime) return 20;
                                      const [hS, mS] = course.startTime.split(':').map(Number);
                                      const [hE, mE] = course.endTime.split(':').map(Number);
                                      let diff = (hE * 60 + mE) - (hS * 60 + mS);
                                      if (diff < 0) diff += 24 * 60;
                                      return diff || 20;
                                    })();

                                    const distanceInMeters = calculatedFromStops > 500
                                      ? calculatedFromStops
                                      : (course.distanceMeters && course.distanceMeters > 500
                                          ? course.distanceMeters
                                          : Math.max(1000, courseDurationMinutes * 350));

                                    const distanceLabel = distanceInMeters >= 1000 
                                      ? `${(distanceInMeters / 1000).toFixed(1).replace('.', ',')} km` 
                                      : `${Math.round(distanceInMeters)} m`;

                                    // Dynamic calculation of transit/travel duration
                                    const durationLabel = (() => {
                                      const [hS, mS] = course.startTime.split(':').map(Number);
                                      const [hE, mE] = course.endTime.split(':').map(Number);
                                      let diff = (hE * 60 + mE) - (hS * 60 + mS);
                                      if (diff < 0) diff += 24 * 60;
                                      return diff >= 60 
                                        ? `${Math.floor(diff / 60)}h ${diff % 60} min` 
                                        : `${diff} min`;
                                    })();

                                    const isSelectedInPreview = false;

                                    const cardBorder = isLt2026
                                      ? (isSelectedInPreview
                                        ? 'border-emerald-400 ring-2 ring-emerald-500/40'
                                        : isActive
                                          ? 'border-amber-400 ring-2 ring-amber-400/40 shadow-md shadow-amber-900/30'
                                          : isPassed
                                            ? 'border-amber-700/60 opacity-90'
                                            : 'border-amber-600/70')
                                      : (isSelectedInPreview
                                        ? 'border-emerald-500 ring-2 ring-emerald-500/30 shadow-lg shadow-emerald-500/10'
                                        : isActive 
                                          ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-lg shadow-indigo-500/5' 
                                          : isPassed
                                            ? (isLightUi ? 'border-slate-200 opacity-80' : 'border-zinc-800 opacity-80')
                                            : (isLightUi ? 'border-slate-200' : 'border-zinc-800'));

                                    const cardBgClass = isLt2026
                                      ? (isSelectedInPreview
                                        ? 'bg-emerald-950/40'
                                        : isActive
                                          ? 'bg-[#4a240e]'
                                          : 'bg-[#33180b]')
                                      : (isSelectedInPreview
                                        ? (isLightUi ? 'bg-emerald-50/70' : 'bg-emerald-950/25')
                                        : isActive
                                          ? (isLightUi ? 'bg-indigo-50/50' : 'bg-indigo-950/20')
                                          : (isLightUi ? 'bg-slate-50/60' : 'bg-zinc-900/90'));

                                    return (
                                      <div key={`${course.tripId || 'trip'}-${idx}`} id={`brigade-course-${idx}`} data-course-id={`course-${course.tripId}`} className="flex flex-col scroll-mt-24">
                                        {/* Course Card */}
                                        <div 
                                          onClick={() => {
                                            setSelectedCourse(course);
                                            scrollTargetTripIdRef.current = course.tripId;
                                            setIsManualCourseSelected(true);
                                            setVehicleSubPage('course_stops');
                                            setFollowing(false);
                                            if (mapRef.current && course.stops && course.stops.length > 0) {
                                              const latLngs = course.stops.map((s: any) => [s.lat, s.lng] as [number, number]);
                                              if (typeof window !== 'undefined' && (window as any).L) {
                                                const L = (window as any).L;
                                                mapRef.current.fitBounds(L.latLngBounds(latLngs), {
                                                  paddingTopLeft: [40, 40],
                                                  paddingBottomRight: [40, panelHeight + 40]
                                                } as any);
                                              }
                                            }
                                          }}
                                          style={isActive ? { borderColor: lineCol, borderWidth: '2px', boxShadow: `0 0 12px ${lineCol}35` } : undefined}
                                          className={`p-3.5 rounded-2xl border flex flex-col gap-2 transition-all relative cursor-pointer hover:scale-[1.01] active:scale-95 ${cardBorder} ${cardBgClass}`}
                                        >
                                          {isActive && (
                                            <div 
                                              className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-indigo-500 rotate-45 rounded-sm border-l border-b border-indigo-400 select-none pointer-events-none" 
                                              style={{ borderColor: lineCol, backgroundColor: lineCol }}
                                            />
                                          )}

                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              <span className={`text-[15px] font-black font-mono tracking-tight ${
                                                isLt2026 ? 'text-amber-100' : (isLightUi ? 'text-slate-900' : 'text-white')
                                              }`}>
                                                {course.startTime} – {course.endTime}
                                              </span>
                                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                                isLt2026 
                                                  ? 'bg-amber-900/90 text-amber-200 border border-amber-600/60 font-black' 
                                                  : (isLightUi ? 'bg-slate-200/90 text-slate-800 border border-slate-300/80 font-black' : 'bg-zinc-800 text-zinc-100 border border-zinc-700/60 font-black')
                                              }`}>
                                                {durationLabel}
                                              </span>
                                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                                isLt2026 
                                                  ? 'bg-amber-900/90 text-amber-200 border border-amber-600/60 font-black' 
                                                  : (isLightUi ? 'bg-slate-200/90 text-slate-800 border border-slate-300/80 font-black' : 'bg-zinc-800 text-zinc-100 border border-zinc-700/60 font-black')
                                              }`}>
                                                {distanceLabel}
                                              </span>
                                            </div>
                                            {isActive && courseStatusLabel && (
                                              <span 
                                                className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded text-white shadow-sm animate-pulse shrink-0"
                                                style={{ backgroundColor: lineCol }}
                                              >
                                                {courseStatusLabel}
                                              </span>
                                            )}
                                          </div>

                                          <div className="flex flex-col gap-1 text-left">
                                            <div className="flex items-center gap-2">
                                              <div className={`w-1.5 h-1.5 rounded-full ${isLt2026 ? 'bg-amber-400' : 'bg-slate-400'}`} />
                                              <span className={`text-xs ${
                                                isLt2026 ? 'text-amber-200/90 font-bold' : (isLightUi ? 'text-slate-700 font-bold' : 'text-zinc-300 font-bold')
                                              }`}>
                                                {course.startStop}
                                              </span>
                                            </div>
                                            
                                            <div className={`w-0.5 h-2.5 ml-0.5 ${isLt2026 ? 'bg-amber-500/80' : 'bg-slate-400 dark:bg-slate-700'}`} />

                                            <div className="flex items-center gap-2">
                                              <div className={`w-1.5 h-1.5 rounded-full ${isLt2026 ? 'bg-amber-300' : 'bg-indigo-500'}`} />
                                              <span className={`text-xs ${
                                                isLt2026 ? 'text-amber-100 font-black' : (isLightUi ? 'text-slate-950 font-black' : 'text-white font-black')
                                              }`}>
                                                {course.endStop}
                                              </span>
                                            </div>
                                          </div>
                                        </div>

                                        {breakMinutes > 0 && (
                                          <div className="flex items-center gap-2.5 py-2.5 px-5 select-none">
                                            <div className={`h-[1px] flex-1 ${isLt2026 ? 'bg-amber-700/80' : (isLightUi ? 'bg-slate-300' : 'bg-zinc-700')}`} />
                                            {delayForThisCourse > 0 ? (
                                              <div className="flex items-center gap-1.5 font-mono text-[11px] font-black uppercase tracking-wider">
                                                <span className="text-rose-500 dark:text-rose-400 drop-shadow-sm flex items-center gap-1">
                                                  <span>
                                                    {actualBreak > 0 
                                                      ? `${actualBreak >= 60 ? `${Math.floor(actualBreak / 60)}h ${actualBreak % 60} min` : `${actualBreak} min`} ${language === 'pl' ? 'przerwy' : 'break'}`
                                                      : (language === 'pl' ? '0 min przerwy' : '0 min break')
                                                    }
                                                  </span>
                                                </span>
                                                <span className={`font-medium text-[10px] normal-case ${isLt2026 ? 'text-amber-200/70' : (isLightUi ? 'text-slate-400' : 'text-zinc-500')}`}>
                                                  ({breakMinutes >= 60 ? `${Math.floor(breakMinutes / 60)}h ${breakMinutes % 60} min` : `${breakMinutes} min`})
                                                </span>
                                              </div>
                                            ) : (
                                              <span className={`text-[11px] font-mono font-black uppercase tracking-wider ${
                                                isLt2026 ? 'text-amber-300 drop-shadow-sm' : (isLightUi ? 'text-slate-600' : 'text-zinc-300')
                                              }`}>
                                                {breakMinutes >= 60 
                                                  ? `${Math.floor(breakMinutes / 60)}h ${breakMinutes % 60} min` 
                                                  : `${breakMinutes} min`
                                                } {language === 'pl' ? 'przerwy' : 'break'}
                                              </span>
                                            )}
                                            <div className={`h-[1px] flex-1 ${isLt2026 ? 'bg-amber-700/80' : (isLightUi ? 'bg-slate-300' : 'bg-zinc-700')}`} />
                                          </div>
                                        )}
                                      </div>
                                    );
                                  });
                                })()}
                                </div>
                              )}

                              {/* Floating Arrow Button of Vehicle's Color */}
                              {!isActiveCourseInView && isTodaySelected && (
                                <button
                                  onClick={() => {
                                    isUserInteractingWithBrigadeRef.current = false;
                                    isScrollingToCourseRef.current = true;
                                    setIsActiveCourseInView(true);
                                    
                                    const container = brigadeScrollContainerRef.current;
                                    if (container) {
                                      let targetIdx = activeCourseIdx;
                                      if (targetIdx === -1 && filteredBrigadeSchedule.length > 0) {
                                        targetIdx = 0;
                                      }
                                      
                                      if (targetIdx !== -1) {
                                        const targetCourse = filteredBrigadeSchedule[targetIdx];
                                        const el = document.getElementById(`brigade-course-${targetIdx}`) || (targetCourse?.tripId ? document.getElementById(`course-${targetCourse.tripId}`) : null);
                                        if (el) {
                                          const containerRect = container.getBoundingClientRect();
                                          const elRect = el.getBoundingClientRect();
                                          const targetScrollTop = container.scrollTop + (elRect.top - containerRect.top) - (containerRect.height / 2) + (elRect.height / 2);
                                          container.scrollTo({
                                            top: targetScrollTop,
                                            behavior: 'smooth'
                                          });
                                        }
                                      }
                                    }

                                    setTimeout(() => {
                                      isScrollingToCourseRef.current = false;
                                      checkActiveCourseVisibility();
                                    }, 800);
                                  }}
                                  style={{ backgroundColor: lineCol }}
                                  className="absolute bottom-6 right-6 p-3.5 rounded-full text-white shadow-xl hover:scale-110 active:scale-95 transition-all duration-200 z-50 cursor-pointer flex items-center justify-center border border-white/20 hover:brightness-110"
                                  title={language === 'pl' ? 'Przejdź do aktualnego kursu' : 'Go to current course'}
                                >
                                  {activeCourseScrollDirection === 'up' ? (
                                    <ArrowUp className="h-5 w-5 stroke-[2.5]" />
                                  ) : (
                                    <ArrowDown className="h-5 w-5 stroke-[2.5]" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="course_stops"
                      custom={true}
                      variants={{
                        enter: {
                          x: '100%',
                          opacity: 0
                        },
                        center: {
                          x: 0,
                          opacity: 1
                        },
                        exit: {
                          x: '100%',
                          opacity: 0
                        }
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      className="absolute inset-0 flex flex-col"
                    >
                      <div className="flex-1 flex flex-col p-4 overflow-hidden gap-3.5 h-full">
                        {/* Header with route name and time */}
                        <div className="flex flex-col border-b border-slate-500/10 pb-2.5 shrink-0 text-left">
                          <span className={`text-[13px] font-black leading-tight truncate ${isLightUi ? 'text-slate-900' : 'text-white'}`}>
                            {selectedCourse?.startStop} – {selectedCourse?.endStop}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold font-mono mt-0.5">
                            {selectedCourse?.startTime} – {selectedCourse?.endTime}
                          </span>
                        </div>

                        {/* List of stops */}
                        <div 
                          id={`stops-seq-scroll-${selectedVehicle?.id || 'offline-course'}`}
                          className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar select-none px-1.5 py-2 w-full text-left"
                          onScroll={handleStopsSeqInteraction}
                          onTouchStart={handleStopsSeqInteraction}
                          onWheel={handleStopsSeqInteraction}
                          onMouseDown={handleStopsSeqInteraction}
                        >
                          <div className="flex flex-col relative gap-0 w-full pb-1">
                            {(() => {
                              const filteredCourseStops = (selectedCourse?.stops || []).filter((s: any) => s && !hiddenStops.includes(String(s.id).trim()));
                              return filteredCourseStops.map((stop: any, origIdx: number) => {
                                const isFirstStop = origIdx === 0;
                                const isLastStop = origIdx === filteredCourseStops.length - 1;
                              const displayTime = stop.departureTime || stop.arrivalTime || '';
                              const isFocusedStop = scrolledStopId === stop.id;

                              return (
                                <div 
                                  key={`${stop.id}-${origIdx}`}
                                  data-stop-id={stop.id}
                                  className={`relative flex items-center w-full py-1 px-3 rounded-xl transition-all duration-300 cursor-pointer ${
                                    isFocusedStop 
                                      ? (isLightUi ? 'bg-slate-100/70 border border-slate-300 shadow-sm' : 'bg-white/5 border border-white/20 shadow-md') 
                                      : 'border border-transparent ' + (isLightUi ? 'hover:bg-slate-50/50' : 'hover:bg-white/2')
                                  }`}
                                  style={isFocusedStop && !isLightUi
                                    ? { backgroundColor: `${lineCol}15`, borderColor: `${lineCol}40` }
                                    : isFocusedStop && isLightUi
                                      ? { backgroundColor: `${lineCol}08`, borderColor: `${lineCol}25` }
                                      : undefined
                                  }
                                  onClick={() => {
                                    userClickedStopRef.current = true;
                                    setScrolledStopId(scrolledStopId === stop.id ? null : stop.id);
                                    setFollowing(false);
                                    if (mapRef.current) {
                                      const targetZoom = Math.max(mapRef.current.getZoom(), 15);
                                      const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, panelHeight / 2, targetZoom);
                                      safeFlyTo(offsetCoords, targetZoom);
                                    }
                                  }}
                                >
                                  {/* Continuous Vertical Line Segment absolute-positioned inside parent (perfectly straight connection!) */}
                                  <div 
                                    className="absolute transition-none"
                                    style={{
                                      left: '36px',
                                      transform: 'translateX(-50%)',
                                      top: isFirstStop ? '50%' : '0px',
                                      bottom: isLastStop ? '50%' : '0px',
                                      width: '6px',
                                      backgroundColor: lineCol,
                                      opacity: 1,
                                      zIndex: 1,
                                      transition: 'none'
                                    }}
                                  />

                                  {/* Column 2: Circle Node Container (Self-contained, centered alignment) */}
                                  <div className="w-12 shrink-0 flex justify-center items-center relative h-full min-h-[32px] z-10">
                                    {/* Circle Node Icon */}
                                    {(() => {
                                      const { isUnavailable: isLineUnavailable } = getLineUnavailableStatus(selectedVehicle, selectedCourse, selectedLineId, customRoutes);

                                      if (isLineUnavailable) {
                                        return (
                                          <div className="z-10 relative flex items-center justify-center">
                                            <div 
                                              className="w-5.5 h-5.5 rounded-full flex items-center justify-center border-2 border-white bg-red-600 shadow-md transition-all duration-300"
                                              title="Znak STOP (Linia niedostępna)"
                                            >
                                              <div className="w-2 h-2 rounded-full bg-white" />
                                            </div>
                                          </div>
                                        );
                                      }

                                      return (
                                        <div className="z-10 relative flex items-center justify-center">
                                          <div 
                                            className="w-5.5 h-5.5 rounded-full flex items-center justify-center border-2 shadow-sm font-black transition-all duration-300"
                                            style={{ 
                                              borderColor: lineCol, 
                                              backgroundColor: '#ffffff',
                                              color: '#000000'
                                            }}
                                          >
                                            <span className="text-[10px] font-mono leading-none">{origIdx + 1}</span>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>

                                  {/* Column 3: Stop Name, time and status (Beautifully enlarged & clear) */}
                                  <div className="flex-1 min-w-0 flex flex-col text-left pl-2 pr-1 justify-center z-10">
                                    <h4 className={`text-[15px] leading-snug truncate flex items-center gap-1.5 ${
                                      origIdx === 0
                                        ? (isLightUi ? 'text-slate-950 font-bold text-[16px]' : 'text-white font-bold text-[16px]')
                                        : (isLightUi ? 'text-slate-750 font-medium' : 'text-slate-250 font-medium')
                                    }`}>
                                      {isStopOnDemand(stop, selectedCourse?.routeId || selectedVehicle?.lineId, stops) && <PulsingHandIcon className="w-4 h-4" />}
                                      <span className="truncate">{stop.name}</span>
                                      {(() => {
                                        const { isUnavailable: isLineUnavailable } = getLineUnavailableStatus(selectedVehicle, selectedCourse, selectedLineId, customRoutes);
                                        if (!isLineUnavailable) return null;
                                        return (
                                          <div 
                                            className="w-4.5 h-4.5 rounded-full bg-red-600 border-2 border-white flex items-center justify-center shrink-0 shadow-xs ml-1"
                                            title="Znak STOP - Linia niedostępna dla podróżnych"
                                          >
                                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                                          </div>
                                        );
                                      })()}
                                      {displayTime && (
                                        <span className={`text-[12px] font-mono font-bold ml-2 shrink-0 ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                                          {displayTime}
                                        </span>
                                      )}
                                      {stop.id && (
                                        <span className="text-[9.5px] font-bold opacity-60 ml-1 font-mono shrink-0">
                                          {formatStopNumberDisplay(stop)}
                                        </span>
                                      )}
                                    </h4>
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Dynamic Vehicle Info Modal */}
      {vehicleInfoModalOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[10005] flex items-center justify-center p-4"
          onClick={() => setVehicleInfoModalOpen(false)}
        >
          <div 
            className={`${isLightUi ? 'bg-white/95 border-slate-200 text-slate-900 shadow-2xl' : 'bg-slate-950/90 border-slate-800/80 text-white shadow-2xl'} border rounded-[28px] w-full max-w-[420px] p-6 flex flex-col gap-5 relative animate-fade-in-custom pointer-events-auto select-none`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className={`flex items-center justify-between border-b ${isLightUi ? 'border-slate-200' : 'border-slate-800/60'} pb-3`}>
              <div className="flex items-center gap-2.5 text-left">
                <div className="p-2 bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 rounded-xl">
                  <Info className="h-5 w-5" />
                </div>
                <div className="flex flex-col text-left">
                  <span className={`text-xs font-bold uppercase tracking-wider ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>Specyfikacja techniczna</span>
                  <span className={`text-base font-black ${isLightUi ? 'text-slate-900' : 'text-white'}`}>#{selectedVehicle?.sideNumber}</span>
                </div>
              </div>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  lastClosePanelTimeRef.current = Date.now();
                  setVehicleInfoModalOpen(false);
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isLightUi ? 'text-slate-500 hover:text-black hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Content list */}
            {(() => {
              if (!selectedVehicle) return null;
              const enriched = getEnrichedSpecs(selectedVehicle, firebasePhotos, dummyVehicleInfo, vehicleConfigs);
              const e = vehicleInfoEmojis || DEFAULT_VEHICLE_INFO_EMOJIS;
              const svgColorClass = isLightUi ? 'text-slate-950 fill-slate-950 stroke-slate-950' : 'text-white';
              const borderClass = isLightUi ? 'border-slate-200/80' : 'border-slate-900/80';
              const labelClass = isLightUi ? 'text-slate-600' : 'text-slate-400';
              const valueClass = isLightUi ? 'text-slate-900' : 'text-white';

              return (
                <div className="flex flex-col gap-3 text-left max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                  {/* Vehicle Photo display at top with watermark */}
                  {enriched.photo && (
                    <div className="flex flex-col gap-1 mb-1">
                      <div 
                        onClick={(e) => {
                          e.stopPropagation();
                          safeOpenFullscreenPhoto({
                            url: enriched.photo!,
                            title: enriched.brand === 'N/A' ? `Pojazd #${enriched.sideNumber}` : `${enriched.brand} ${enriched.model} (#${enriched.sideNumber})`,
                            copyright: enriched.copyright
                          });
                        }}
                        className="overflow-hidden rounded-2xl border border-slate-700/60 aspect-video relative group select-none shrink-0 shadow-lg bg-black/40 cursor-pointer"
                      >
                        <img 
                          src={enriched.photo} 
                          alt={`${enriched.brand} ${enriched.model}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 opacity-70 group-hover:opacity-40 transition-opacity pointer-events-none" />
                        <div className="absolute top-2 left-2.5 text-[10px] font-black uppercase tracking-wider text-white/95 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/15 shadow-md flex items-center gap-1.5 select-none pointer-events-none">
                          <span>{enriched.brand === 'N/A' ? `Pojazd #${enriched.sideNumber}` : `${enriched.brand} ${enriched.model}`}</span>
                        </div>
                        <div className="absolute top-2 right-2 bg-black/75 backdrop-blur-md text-white p-1.5 rounded-lg border border-white/20 shadow-md opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-[10px] font-bold">
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Powiększ</span>
                        </div>
                        {enriched.copyright && (
                          <div className="absolute bottom-2 right-2 text-[10px] font-bold text-white/95 bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/20 shadow-md flex items-center gap-1 select-none pointer-events-none drop-shadow-md">
                            <span>© {enriched.copyright}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Header Tab Number (Only for real non-dummy vehicles) */}
                  {(!selectedVehicle?.isDummy && !enriched.isDummyMatch) && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-2`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.headerNumber, '🔢', `w-4 h-4 inline-block ${svgColorClass}`)}</span> nr.tab.
                      </span>
                      <span className={`text-sm font-black font-mono ${valueClass}`}>#{enriched.sideNumber}</span>
                    </div>
                  )}

                  {/* Ciekawostki & Opis taboru */}
                  {(enriched.trivia || enriched.description) && (
                    <div className={`p-3.5 rounded-2xl border transition-all ${
                      isLightUi 
                        ? 'bg-amber-50/90 border-amber-200/80 text-amber-950' 
                        : 'bg-amber-950/30 border-amber-800/40 text-amber-100'
                    }`}>
                      <div className="flex items-center gap-1.5 font-black text-xs uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                        <span>Ciekawostka i opis</span>
                      </div>
                      {enriched.trivia && (
                        <p className="text-xs font-medium leading-relaxed whitespace-pre-wrap">
                          {enriched.trivia}
                        </p>
                      )}
                      {enriched.description && (
                        <p className="text-xs font-normal opacity-85 mt-1.5 pt-1.5 border-t border-amber-500/20 leading-relaxed whitespace-pre-wrap">
                          {enriched.description}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Dane techniczne Header */}
                  <div className="text-xs font-black uppercase tracking-wider text-indigo-500 dark:text-indigo-400 mt-1 border-b border-indigo-500/20 pb-1">
                    Dane techniczne
                  </div>

                  {/* Multiple Photos Gallery in Modal */}
                  {enriched.photos && enriched.photos.length > 0 && (
                    <div className="flex flex-col gap-2 mb-2">
                      <div 
                        onClick={(e) => {
                          e.stopPropagation();
                          safeOpenFullscreenPhoto({
                            url: enriched.photos[0].url,
                            title: enriched.brand ? `${enriched.brand} ${enriched.model} (#${enriched.sideNumber})` : `Pojazd #${enriched.sideNumber}`,
                            copyright: enriched.photos[0].copyright
                          });
                        }}
                        className="overflow-hidden rounded-2xl border border-slate-700/60 aspect-video relative group select-none shrink-0 shadow-lg bg-black/40 cursor-pointer"
                      >
                        <img 
                          src={enriched.photos[0].url} 
                          alt={`${enriched.brand} ${enriched.model}`}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 opacity-70 group-hover:opacity-40 transition-opacity pointer-events-none" />
                        <div className="absolute top-2 left-2.5 text-[10px] font-black uppercase tracking-wider text-white/95 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/15 shadow-md flex items-center gap-1.5 select-none pointer-events-none">
                          <span>{!enriched.brand ? `Pojazd #${enriched.sideNumber}` : `${enriched.brand} ${enriched.model}`}</span>
                        </div>
                        <div className="absolute top-2 right-2 bg-black/75 backdrop-blur-md text-white p-1.5 rounded-lg border border-white/20 shadow-md opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-[10px] font-bold">
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Powiększ</span>
                        </div>
                        {enriched.photos[0].copyright && (
                          <div className="absolute bottom-2 right-2 text-[10px] font-bold text-white/95 bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/20 shadow-md flex items-center gap-1 select-none pointer-events-none drop-shadow-md">
                            <span>© {enriched.photos[0].copyright}</span>
                          </div>
                        )}
                      </div>

                      {enriched.photos.length > 1 && (
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 px-0.5">
                          {enriched.photos.map((photoObj: any, pIdx: number) => (
                            <div
                              key={pIdx}
                              onClick={(e) => {
                                e.stopPropagation();
                                safeOpenFullscreenPhoto({
                                  url: photoObj.url,
                                  title: enriched.brand ? `${enriched.brand} ${enriched.model} - Zdjęcie #${pIdx + 1}` : `Pojazd #${enriched.sideNumber} - Zdjęcie #${pIdx + 1}`,
                                  copyright: photoObj.copyright
                                });
                              }}
                              className="w-20 h-14 rounded-xl overflow-hidden border border-slate-700/60 bg-black shrink-0 relative cursor-pointer group hover:border-amber-400 transition-all shadow-sm"
                            >
                              <img src={photoObj.url} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300" referrerPolicy="no-referrer" />
                              {photoObj.copyright && (
                                <div className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] font-bold text-white text-center truncate px-1 py-0.5">
                                  © {photoObj.copyright}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Dynamic Fields */}
                  {enriched.patron && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🎖️</span> Patron pojazdu
                      </span>
                      <span className="text-xs font-black text-amber-500 dark:text-amber-400 text-right max-w-[200px] truncate">{enriched.patron}</span>
                    </div>
                  )}

                  <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                    <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                      <span>{renderEmojiOrSvg(e.vehicleType, (selectedVehicle as any)?.type === 'train' ? '<svg class="w-4 h-4 inline-block fill-current" viewBox="0 0 24 24"><path d="M11.625.225q2.285-.451 2.025 1.8-.956 1.466-2.4.45-.715-1.265.375-2.25m5.55 3.45q3.139-.199 2.475 2.85-1.482 1.869-3.3.3-1.021-1.981.825-3.15m-.6 12.45q-.106-.316-.45-.3-1.207-1.663.075-3.3 2.237-1.651 4.05.45.997 2.643-1.575 3.675-1.226.313-2.1-.525" /><path d="M16.125 15.825q.343-.017.45.3-.343.017-.45-.3m-10.2.9q4.203-.258 4.275 3.9-.36 2.31-2.625 2.925-3.09.462-4.125-2.475-.5-3.203 2.475-4.35" /></svg>' : '🚋', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Typ pojazdu
                    </span>
                    <span className={`text-xs font-bold ${valueClass}`}>
                      {[enriched.typeName, enriched.vehicleCharacteristics].filter(Boolean).join(' • ')}
                    </span>
                  </div>

                  {enriched.brand && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.brand, '🏭', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Marka pojazdu
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.brand}</span>
                    </div>
                  )}

                  {enriched.model && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.model, '🚘', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Model pojazdu
                      </span>
                      <span className={`text-xs font-black ${valueClass}`}>{enriched.model}</span>
                    </div>
                  )}

                  {Boolean(enriched.year && enriched.year > 0) && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.year, '📅', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Rok produkcji
                      </span>
                      <span className={`text-xs font-mono font-bold ${valueClass}`}>{enriched.year}</span>
                    </div>
                  )}

                  {enriched.carrier && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.carrier, '🏢', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Przewoźnik
                      </span>
                      <span className={`text-xs font-bold ${valueClass} text-right max-w-[170px] truncate`}>{enriched.carrier}</span>
                    </div>
                  )}

                  {enriched.driveType && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>⚡</span> Napęd
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.driveType}</span>
                    </div>
                  )}

                  {enriched.length && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>📏</span> Długość
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.length} m</span>
                    </div>
                  )}

                  {enriched.passengersDoors && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🚪</span> Drzwi
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.passengersDoors}</span>
                    </div>
                  )}

                  {enriched.seats !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>💺</span> Miejsca siedzące
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.seats}</span>
                    </div>
                  )}

                  {enriched.standingPlaces !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🧍</span> Miejsca stojące
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.standingPlaces}</span>
                    </div>
                  )}

                  {(enriched.seats !== undefined && enriched.standingPlaces !== undefined) && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>👥</span> Pojemność całkowita
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.seats + enriched.standingPlaces}</span>
                    </div>
                  )}

                  {enriched.floorHeight && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.floor, '♿', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Wysokość podłogi
                      </span>
                      <span className={`text-xs font-bold ${enriched.hasLowFloor ? 'text-emerald-500 dark:text-emerald-400' : valueClass}`}>
                        {enriched.floorHeight}
                      </span>
                    </div>
                  )}

                  {enriched.hasAc !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>{renderEmojiOrSvg(e.ac, '❄️', `w-4 h-4 inline-block ${svgColorClass}`)}</span> Klimatyzacja
                      </span>
                      <span className={`text-xs font-bold ${enriched.hasAc ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.hasAc ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.monitoring !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>📹</span> Monitoring
                      </span>
                      <span className={`text-xs font-bold ${enriched.monitoring ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.monitoring ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.internalMonitor !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>📺</span> Ekrany wewnętrzne
                      </span>
                      <span className={`text-xs font-bold ${enriched.internalMonitor ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.internalMonitor ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.kneelingMechanism !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🧎</span> Przyklęk
                      </span>
                      <span className={`text-xs font-bold ${enriched.kneelingMechanism ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.kneelingMechanism ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.wheelchairsRamp !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>♿</span> Rampa dla wózków
                      </span>
                      <span className={`text-xs font-bold ${enriched.wheelchairsRamp ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.wheelchairsRamp ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.usb !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🔌</span> Gniazda USB
                      </span>
                      <span className={`text-xs font-bold ${enriched.usb ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.usb ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.voiceAnnouncements !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>📢</span> Zapowiedzi głosowe
                      </span>
                      <span className={`text-xs font-bold ${enriched.voiceAnnouncements ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.voiceAnnouncements ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.ticketMachine !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🎟️</span> Biletomat
                      </span>
                      <span className={`text-xs font-bold ${enriched.ticketMachine ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.ticketMachine ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.aed !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🫀</span> AED
                      </span>
                      <span className={`text-xs font-bold ${enriched.aed ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.aed ? 'Tak' : 'Brak'}
                      </span>
                    </div>
                  )}

                  {enriched.bikeHolders !== undefined && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>🚲</span> Uchwyty na rowery
                      </span>
                      <span className={`text-xs font-bold ${enriched.bikeHolders > 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {enriched.bikeHolders > 0 ? `Tak (${enriched.bikeHolders})` : 'Brak'}
                      </span>
                    </div>
                  )}

                  {(enriched.type !== 'bus' && enriched.type !== 'autobus' && String(enriched.typeName || '').toLowerCase() !== 'autobus' && enriched.bidirectional !== undefined) && (
                    <div className={`flex items-center justify-between border-b ${borderClass} pb-1.5`}>
                      <span className={`text-xs font-bold ${labelClass} flex items-center gap-1.5`}>
                        <span>↔️</span> Dwukierunkowy
                      </span>
                      <span className={`text-xs font-bold ${valueClass}`}>{enriched.bidirectional ? 'Tak' : 'Nie'}</span>
                    </div>
                  )}

                  {enriched.url && (
                    <a 
                      href={enriched.url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 p-3 mt-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Karta pojazdu</span>
                    </a>
                  )}
                </div>
              );
            })()}

            {/* Footer button */}
            <button 
              onClick={() => setVehicleInfoModalOpen(false)}
              className="mt-2 w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-widest py-3 rounded-xl transition-all shadow-md cursor-pointer"
            >
              Zamknij informacje
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Photo Lightbox Modal */}
      {fullscreenPhoto && (
        <div 
          className="fixed inset-0 z-[10020] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-between pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] px-3 sm:px-6 select-none animate-fade-in-custom overflow-hidden"
          onClick={closeFullscreenPhoto}
        >
          {/* Top Bar Controls */}
          <div 
            className="w-full max-w-5xl flex items-center justify-between gap-2.5 py-3 px-3.5 sm:px-4 rounded-2xl bg-slate-900/95 border border-slate-800 text-white z-20 shadow-2xl shrink-0 mt-1 sm:mt-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 pr-1">
              <span className="p-1.5 sm:p-2 rounded-xl bg-indigo-500/20 text-indigo-400 shrink-0">
                <Maximize2 className="w-4 h-4" />
              </span>
              <span className="text-xs sm:text-sm font-bold truncate text-slate-100">
                {fullscreenPhoto.title}
              </span>
            </div>

            {/* Zoom Control Buttons */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                onClick={() => {
                  setPhotoZoom(prev => {
                    const next = Math.max(1, prev - 0.5);
                    if (next <= 1) setPhotoPan({ x: 0, y: 0 });
                    return next;
                  });
                }}
                disabled={photoZoom <= 1}
                className="w-8.5 h-8.5 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all cursor-pointer flex items-center justify-center shrink-0"
                title="Pomniejsz (-)"
              >
                <ZoomOut className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
              </button>

              <span className="px-1.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] sm:text-xs font-mono font-bold text-indigo-400 min-w-[42px] sm:min-w-[48px] text-center">
                {Math.round(photoZoom * 100)}%
              </span>

              <button
                onClick={() => setPhotoZoom(prev => Math.min(5, prev + 0.5))}
                disabled={photoZoom >= 5}
                className="w-8.5 h-8.5 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all cursor-pointer flex items-center justify-center shrink-0"
                title="Powiększ (+)"
              >
                <ZoomIn className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
              </button>

              {photoZoom > 1 && (
                <button
                  onClick={() => {
                    setPhotoZoom(1);
                    setPhotoPan({ x: 0, y: 0 });
                  }}
                  className="w-8.5 h-8.5 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-300 hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0"
                  title="Resetuj przybliżenie"
                >
                  <RotateCcw className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </button>
              )}

              <div className="w-px h-5 bg-slate-800 mx-0.5" />

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  closeFullscreenPhoto();
                }}
                className="w-8.5 h-8.5 sm:w-10 sm:h-10 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 active:bg-rose-500/40 text-rose-300 hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0"
                title="Zamknij (Esc)"
              >
                <X className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Main Image Stage with Touch Pinch & Mouse Drag */}
          <div 
            className="flex-1 w-full flex items-center justify-center relative overflow-hidden my-2 sm:my-4 cursor-grab active:cursor-grabbing touch-none select-none"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => {
              if (e.deltaY < 0) {
                setPhotoZoom(prev => Math.min(5, prev + 0.25));
              } else {
                setPhotoZoom(prev => {
                  const next = Math.max(1, prev - 0.25);
                  if (next <= 1) setPhotoPan({ x: 0, y: 0 });
                  return next;
                });
              }
            }}
            onMouseDown={(e) => {
              if (photoZoom > 1) {
                setIsDraggingPhoto(true);
                setDragStart({ x: e.clientX - photoPan.x, y: e.clientY - photoPan.y });
              }
            }}
            onMouseMove={(e) => {
              if (isDraggingPhoto && photoZoom > 1) {
                setPhotoPan({
                  x: e.clientX - dragStart.x,
                  y: e.clientY - dragStart.y
                });
              }
            }}
            onMouseUp={() => setIsDraggingPhoto(false)}
            onMouseLeave={() => setIsDraggingPhoto(false)}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const dist = Math.hypot(
                  e.touches[0].clientX - e.touches[1].clientX,
                  e.touches[0].clientY - e.touches[1].clientY
                );
                touchStartRef.current.dist = dist;
                touchStartRef.current.zoom = photoZoom;
              } else if (e.touches.length === 1) {
                const now = Date.now();
                if (now - touchStartRef.current.lastTap < 300) {
                  // Double-tap zoom toggle
                  if (photoZoom > 1) {
                    setPhotoZoom(1);
                    setPhotoPan({ x: 0, y: 0 });
                  } else {
                    setPhotoZoom(2.5);
                  }
                  touchStartRef.current.lastTap = 0;
                } else {
                  touchStartRef.current.lastTap = now;
                  touchStartRef.current.x = e.touches[0].clientX - photoPan.x;
                  touchStartRef.current.y = e.touches[0].clientY - photoPan.y;
                }
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && touchStartRef.current.dist > 0) {
                const currDist = Math.hypot(
                  e.touches[0].clientX - e.touches[1].clientX,
                  e.touches[0].clientY - e.touches[1].clientY
                );
                const scale = currDist / touchStartRef.current.dist;
                const newZoom = Math.min(5, Math.max(1, touchStartRef.current.zoom * scale));
                setPhotoZoom(newZoom);
                if (newZoom <= 1) setPhotoPan({ x: 0, y: 0 });
              } else if (e.touches.length === 1 && photoZoom > 1) {
                setPhotoPan({
                  x: e.touches[0].clientX - touchStartRef.current.x,
                  y: e.touches[0].clientY - touchStartRef.current.y
                });
              }
            }}
            onTouchEnd={(e) => {
              if (e.touches.length < 2) {
                touchStartRef.current.dist = 0;
              }
            }}
            onDoubleClick={() => {
              if (photoZoom > 1) {
                setPhotoZoom(1);
                setPhotoPan({ x: 0, y: 0 });
              } else {
                setPhotoZoom(2.5);
              }
            }}
          >
            <img
              src={fullscreenPhoto.url}
              alt={fullscreenPhoto.title}
              className="max-w-full max-h-[78vh] sm:max-h-[82vh] object-contain transition-transform duration-75 ease-out select-none shadow-2xl rounded-2xl pointer-events-none"
              style={{
                transform: `scale(${photoZoom}) translate(${photoPan.x / photoZoom}px, ${photoPan.y / photoZoom}px)`,
                touchAction: 'none'
              }}
              draggable={false}
            />
          </div>

          {/* Bottom Footer Hint & Copyright */}
          <div 
            className="w-full max-w-5xl flex items-center justify-between text-xs text-slate-400 px-4 py-2.5 bg-slate-900/90 border border-slate-800 rounded-xl backdrop-blur-md z-20 shrink-0 mb-1 sm:mb-0"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[11px] text-slate-400 font-medium">
              <span className="hidden sm:inline">Kółko myszy / dwuklik / przeciągnięcie: sterowanie • Esc: zamknij</span>
              <span className="sm:hidden">Dotknij 2x lub rozsuń palce, aby przybliżyć</span>
            </span>
            {fullscreenPhoto.copyright && (
              <span className="font-bold text-slate-300 ml-auto shrink-0 pl-2">
                © {fullscreenPhoto.copyright}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Temporary Floating Popup for Custom Vehicle Eye Filter ("Wyświetlono X pojazdów") */}
      {eyeFilterToast && (
        <div className="fixed bottom-24 sm:bottom-12 left-1/2 -translate-x-1/2 z-[10015] px-4.5 py-3 rounded-2xl bg-slate-900/95 text-white border border-amber-500/80 shadow-2xl backdrop-blur-md flex items-center gap-3.5 animate-bounce-short pointer-events-auto">
          <div className="relative flex items-center justify-center shrink-0">
            <span className="h-3 w-3 rounded-full bg-emerald-400 animate-ping absolute" />
            <span className="h-3 w-3 rounded-full bg-emerald-500 relative" />
          </div>

          <div className="flex items-center gap-2">
            <Eye className="h-4.5 w-4.5 text-amber-400 shrink-0" />
            <span className="text-xs sm:text-sm font-black tracking-wide text-white whitespace-nowrap">
              {eyeFilterToast}
            </span>
          </div>

          <button
            onClick={() => setEyeFilterToast(null)}
            className="ml-1 p-1 hover:bg-white/20 rounded-lg text-white/80 hover:text-white transition-all cursor-pointer"
            title="Zamknij"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Floating Toast Message overlay */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 15, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed bottom-32 left-1/2 -translate-x-1/2 bg-slate-950/90 backdrop-blur-xl border border-cyan-500/40 text-cyan-200 font-extrabold text-xs tracking-wide px-5 py-3 rounded-2xl shadow-[0_15px_35px_rgba(0,0,0,0.6)] z-[10010] flex items-center gap-2.5 pointer-events-none select-none"
          >
            <i className="fa-solid fa-droplet text-cyan-400 text-sm shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>



      {/* Animated Sliding Share Toast */}
      <AnimatePresence>
        {shareToast && shareToast.visible && (
          <motion.div
            initial={{ y: 150, x: '-50%', opacity: 0 }}
            animate={{ y: 0, x: '-50%', opacity: 1 }}
            exit={{ y: 150, x: '-50%', opacity: 0 }}
            transition={{ type: 'spring', damping: 20, stiffness: 220 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[10020] w-[calc(100%-2rem)] max-w-sm pointer-events-auto"
          >
            <div 
              style={{ 
                backgroundColor: shareToast.color, 
                boxShadow: `0 12px 40px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.3)` 
              }}
              className="border border-white/25 rounded-2xl p-4 flex items-center gap-3 text-left text-white"
            >
              <div 
                className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white shrink-0 shadow-inner font-bold text-sm"
              >
                {shareToast.success ? (
                  <svg className="w-5.5 h-5.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <span className="text-xl font-black">!</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-black text-white leading-snug tracking-tight drop-shadow-sm">
                  {shareToast.message}
                </p>
                <p className="text-[11px] text-white/90 font-bold tracking-normal mt-0.5 drop-shadow-xs">
                  {shareToast.success ? (language === 'pl' ? 'Pomyślnie skopiowano do schowka!' : 'Successfully copied to clipboard!') : (language === 'pl' ? 'Kopiowanie nie powiodło się!' : 'Failed to copy!')}
                </p>
              </div>
              <button 
                onClick={() => setShareToast(null)}
                className="w-7 h-7 rounded-full bg-black/15 hover:bg-black/25 text-white/90 hover:text-white flex items-center justify-center transition-colors cursor-pointer border border-white/10"
              >
                <X className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stop Timetable Modal */}
      {isTimetableModalOpen && selectedStop && (() => {
        const tramMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_tram_color=([^;]+)/) : null;
        const defaultTramColor = '#F7941F';
        const activeTramColor = customTramColor || (tramMatch ? decodeURIComponent(tramMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_tram_color')) || defaultTramColor);

        const busMatch = typeof document !== 'undefined' ? document.cookie.match(/custom_bus_color=([^;]+)/) : null;
        const defaultBusColor = '#bd202e';
        const activeBusColor = customBusColor || (busMatch ? decodeURIComponent(busMatch[1]) : (typeof localStorage !== 'undefined' && localStorage.getItem('custom_bus_color')) || defaultBusColor);

        const stopLines = getLinesForStop(selectedStop.id, selectedStop.name);
        const isTramStop = stopLines.some(lineId => LINES[lineId]?.type === 'tram');
        const modalColor = isTramStop ? activeTramColor : activeBusColor;

        return (
          <div 
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
            onClick={() => setIsTimetableModalOpen(false)}
          >
            <div 
              className={`rounded-[28px] w-full max-w-[650px] h-[600px] shadow-2xl flex flex-col overflow-hidden relative select-none animate-fade-in-custom pointer-events-auto border-2 ${panelBgClass}`}
              style={{ borderColor: modalColor }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top accent bar matching chosen color */}
              <div 
                className="absolute top-0 left-0 right-0 h-[4px] rounded-t-[28px] pointer-events-none z-10"
                style={{ background: modalColor }}
              />

              {/* Modal Header */}
              <div className={`flex items-center justify-between px-6 py-5 border-b relative pt-6 ${panelDividerClass}`}>
                <div className="flex flex-col">
                  <h3 className={`text-base font-black flex items-center gap-2 ${isLightUi ? 'text-slate-900' : 'text-white'}`}>
                    <Clock className="h-5 w-5" style={{ color: modalColor }} />
                    {selectedStop.name}
                  </h3>
                  {shouldDisplayStopCode(selectedStop.stopCode) && (
                    <span className={`text-xs font-semibold mt-0.5 ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                      {language === 'pl' ? `Kod przystanku: ${selectedStop.stopCode}` : `Stop Code: ${selectedStop.stopCode}`}
                    </span>
                  )}
                </div>
                <button 
                  onClick={() => setIsTimetableModalOpen(false)} 
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer border ${
                    isLightUi 
                      ? 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-500 hover:text-slate-800' 
                      : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-slate-400 hover:text-white'
                  }`}
                  title={language === 'pl' ? 'Zamknij' : 'Close'}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

            {/* Modal Body */}
            <div className="flex-1 flex flex-col p-6 overflow-hidden gap-4">
              {/* Date / Day Type Selector */}
              <div className={`grid grid-cols-3 gap-2 p-1 border rounded-2xl ${
                isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-zinc-900 border-zinc-850'
              }`}>
                <button
                  onClick={() => {
                    setTimetableDate('2026-07-14');
                    setTimetableFilterLine('all');
                  }}
                  className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer text-center ${
                    timetableDate === '2026-07-14'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : isLightUi
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {language === 'pl' ? 'Dzień roboczy' : 'Weekday'}
                </button>
                <button
                  onClick={() => {
                    setTimetableDate('2026-07-18');
                    setTimetableFilterLine('all');
                  }}
                  className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer text-center ${
                    timetableDate === '2026-07-18'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : isLightUi
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {language === 'pl' ? 'Sobota' : 'Saturday'}
                </button>
                <button
                  onClick={() => {
                    setTimetableDate('2026-07-19');
                    setTimetableFilterLine('all');
                  }}
                  className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer text-center ${
                    timetableDate === '2026-07-19'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : isLightUi
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {language === 'pl' ? 'Niedziela' : 'Sunday'}
                </button>
              </div>

              {/* Line Filter Pills */}
              {!timetableLoading && timetableDepartures.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin select-none shrink-0">
                  <button
                    onClick={() => setTimetableFilterLine('all')}
                    className={`px-3 py-1.5 text-xs font-extrabold rounded-lg transition-colors cursor-pointer shrink-0 ${
                      timetableFilterLine === 'all'
                        ? 'bg-emerald-500 text-white'
                        : isLightUi
                          ? 'bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-800'
                          : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-850'
                    }`}
                  >
                    {language === 'pl' ? 'Wszystkie linie' : 'All lines'}
                  </button>
                  {Array.from(new Set(timetableDepartures.map(d => d.routeId)))
                    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                    .map((lineId, idx) => {
                      const lineObj = LINES[lineId];
                      const lineColor = lineObj?.color || '#4f46e5';
                      return (
                        <button
                          key={`tb-line-${lineId}-${idx}`}
                          onClick={() => setTimetableFilterLine(lineId)}
                          className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer shrink-0 border flex items-center gap-1.5 ${
                            timetableFilterLine === lineId
                              ? 'text-white'
                              : isLightUi
                                ? 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-800'
                                : 'bg-zinc-900 border-zinc-850 text-zinc-400 hover:text-zinc-200'
                          }`}
                          style={timetableFilterLine === lineId ? { backgroundColor: lineColor, borderColor: lineColor } : {}}
                        >
                          <span 
                            className="w-2 h-2 rounded-full inline-block" 
                            style={timetableFilterLine === lineId ? { backgroundColor: '#ffffff' } : { backgroundColor: lineColor }} 
                          />
                          {lineId}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Departures List */}
              <div className={`flex-1 flex flex-col overflow-hidden min-h-0 border rounded-2xl p-4 ${
                isLightUi ? 'bg-slate-50/50 border-slate-200' : 'bg-zinc-900/40 border-zinc-850'
              }`}>
                {timetableLoading ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 gap-3">
                    <RefreshCw className="h-8 w-8 text-indigo-500 animate-spin" />
                    <span className="text-xs text-slate-500 font-bold">
                      {language === 'pl' ? 'Pobieranie rozkładu...' : 'Fetching timetable...'}
                    </span>
                  </div>
                ) : (() => {
                  let filteredDepartures = timetableFilterLine === 'all'
                    ? timetableDepartures
                    : timetableDepartures.filter(d => d.routeId === timetableFilterLine);

                  if (selectedStop) {
                    filteredDepartures = filteredDepartures.filter(dep => {
                      const dir = String(dep.stopHeadsign || dep.headsign || '').toLowerCase();
                      if (dir.includes('przyjazd') || dir.includes('arrival')) {
                        return false;
                      }
                      
                      if (isSameTerminal(dir, selectedStop.name || '')) {
                        return false;
                      }
                      return true;
                    });
                  }

                  if (filteredDepartures.length === 0) {
                    return (
                      <div className="flex-1 flex flex-col items-center justify-center py-12 text-slate-500 text-xs font-bold">
                        {language === 'pl' ? 'Brak zaplanowanych odjazdów' : 'No scheduled departures found'}
                      </div>
                    );
                  }

                  return (
                    <div className={`flex-1 overflow-y-auto scrollbar-thin divide-y pr-1 ${
                      isLightUi ? 'divide-slate-200' : 'divide-zinc-800/30'
                    }`}>
                      {filteredDepartures.map((dep, idx) => {
                        const lineObj = LINES[dep.routeId];
                        const lineColor = lineObj?.color || '#3b82f6';
                        return (
                          <div key={idx} className={`flex items-center justify-between py-2.5 px-2 rounded-lg transition-all ${
                            isLightUi ? 'hover:bg-slate-100/50' : 'hover:bg-zinc-850/30'
                          }`}>
                            <div className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                              {/* Route Badge */}
                              <span 
                                className="px-2 py-1 text-xs font-black rounded-lg text-white text-center min-w-[36px]" 
                                style={{ backgroundColor: lineColor }}
                              >
                                {dep.routeId}
                              </span>
                              <div className="flex flex-col min-w-0 flex-1">
                                <span className={`text-xs font-bold line-clamp-1 ${
                                  isLightUi ? 'text-slate-800' : 'text-zinc-100'
                                }`}>
                                  {dep.stopHeadsign || dep.headsign || (language === 'pl' ? 'Kierunek nieznany' : 'Unknown destination')}
                                </span>
                                <span className={`text-[10px] font-mono ${
                                  isLightUi ? 'text-slate-455' : 'text-zinc-500'
                                }`}>
                                  {language === 'pl' ? `Brygada: ${dep.brigade || 'brak'} • Kurs: ${dep.tripId}` : `Brigade: ${dep.brigade || 'none'} • Trip: ${dep.tripId}`}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {dep.wheelchairAccessible && (
                                <span title={language === 'pl' ? 'Dostępny dla wózków' : 'Wheelchair accessible'}>
                                  <Accessibility className="h-3.5 w-3.5 text-sky-400" />
                                </span>
                              )}
                              {isStopOnDemand(dep, dep.lineId || selectedVehicle?.lineId || selectedCourse?.routeId || selectedLineId, stops) && (
                                <PulsingHandIcon className="w-4 h-4" />
                              )}
                              <span className={`text-sm font-black font-mono min-w-[48px] text-right ${
                                isLightUi ? 'text-emerald-600' : 'text-emerald-400'
                              }`}>
                                {dep.departureTime}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      );
    })()}

      {/* Centered Blocking Search/Filter Modal */}
      <div 
        className={`fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 transition-all duration-150 ${isSearchModalOpen ? 'opacity-100 visible pointer-events-auto' : 'opacity-0 invisible pointer-events-none'}`}
        onClick={handleCloseSearchModal}
      >
        <div 
          className={`rounded-[28px] w-full max-w-[580px] h-[550px] shadow-2xl flex flex-col overflow-hidden relative select-none pointer-events-auto border transition-all duration-150 ${panelBgClass} ${isSearchModalOpen ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className={`flex items-center gap-3 px-5 pt-5 pb-3 border-b ${panelDividerClass}`}>
            <button 
              onClick={handleCloseSearchModal} 
              className="text-slate-400 hover:text-red-400 transition-colors cursor-pointer p-1"
              title={language === 'pl' ? 'Wróć' : 'Back'}
            >
                <ArrowLeft className="h-5 w-5" />
              </button>
              
              <div className="relative flex-1 flex items-center">
                <input 
                  ref={modalSearchInputRef}
                  type="text" 
                  placeholder={language === 'pl' ? 'Wyszukiwanie (linia, pojazd, przystanek)...' : 'Search (line, vehicle, stop)...'} 
                  value={modalSearchVal} 
                  onChange={(e) => setModalSearchVal(e.target.value)} 
                  className={`w-full border-transparent text-sm rounded-full pl-5 pr-10 py-2.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium ${
                    isLightUi 
                      ? 'bg-slate-50 text-slate-800 placeholder-slate-500 border border-slate-200' 
                      : isMidnightUi
                        ? 'bg-zinc-900 text-zinc-100 placeholder-zinc-500'
                        : isGrayUi
                          ? 'bg-[#41484f] text-white placeholder-slate-350'
                          : 'bg-[#2a303c] text-slate-100 placeholder-slate-400'
                  }`} 
                  autoFocus 
                />
                {modalSearchVal ? (
                  <button 
                    onClick={() => setModalSearchVal('')} 
                    className="absolute right-3.5 text-slate-400 hover:text-red-400 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <Search className="absolute right-3.5 text-slate-400 h-4 w-4 pointer-events-none" />
                )}
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto px-5 pb-5 pt-3 scrollbar-thin">
              {!modalSearchVal.trim() ? (
                /* Default "How to Use" state */
                <div className="flex flex-col h-full py-2">
                  <h3 className={`text-center font-extrabold text-base mt-2 mb-6 tracking-wide ${panelHeadingClass}`}>
                    {language === 'pl' ? 'Jak korzystać z wyszukiwania?' : (language === 'cs' ? 'Jak používat vyhledávání?' : 'How to use search?')}
                  </h3>
                  
                  <div className="space-y-3.5 max-w-md mx-auto w-full">
                    <div className={`p-4 rounded-2xl border flex flex-col items-center justify-center text-center shadow-sm ${
                      isLightUi 
                        ? 'bg-slate-50/50 border-slate-100' 
                        : isMidnightUi
                          ? 'bg-zinc-950/40 border-zinc-900'
                          : isGrayUi
                            ? 'bg-[#41484f]/40 border-slate-600/40'
                            : 'bg-[#242b35] border-slate-800/60'
                    }`}>
                      <i className="fa-solid fa-bus-simple text-indigo-400 mb-2 text-lg"></i>
                      <div className={`font-bold text-sm ${panelHeadingClass}`}>
                        {language === 'pl' ? 'Wyszukiwanie linii' : (language === 'cs' ? 'Vyhledávání linek' : 'Search lines')}
                      </div>
                      <div className={`text-xs mt-1 ${panelSubTextClass}`}>
                        {language === 'pl' ? 'Wpisz numer linii (np. 83, 115, 2) aby zobaczyć jej trasę i przystanki.' : (language === 'cs' ? 'Zadejte číslo linky (např. 83, 115, 2) pro zobrazení její trasy a zastávek.' : 'Type line number (e.g. 83, 115, 2) to see its route and stops.')}
                      </div>
                    </div>

                    <div className={`p-4 rounded-2xl border flex flex-col items-center justify-center text-center shadow-sm ${
                      isLightUi 
                        ? 'bg-slate-50/50 border-slate-100' 
                        : isMidnightUi
                          ? 'bg-zinc-950/40 border-zinc-900'
                          : isGrayUi
                            ? 'bg-[#41484f]/40 border-slate-600/40'
                            : 'bg-[#242b35] border-slate-800/60'
                    }`}>
                      <RefreshCw className="h-5 w-5 text-indigo-400 mb-2" />
                      <div className={`font-bold text-sm ${panelHeadingClass}`}>
                        {language === 'pl' ? 'Wyszukiwanie pojazdów' : (language === 'cs' ? 'Vyhledávání vozidel' : 'Search vehicles')}
                      </div>
                      <div className={`text-xs mt-1 ${panelSubTextClass}`}>
                        {language === 'pl' ? 'Wyszukaj pojazd według modelu lub numeru bocznego (np. MAN, 3016).' : (language === 'cs' ? 'Vyhledejte vozidlo podle modelu nebo evidenčního čísla (např. MAN, 3016).' : 'Search vehicle by model or side number (e.g. MAN, 3016).')}
                      </div>
                    </div>

                    <div className={`p-4 rounded-2xl border flex flex-col items-center justify-center text-center shadow-sm ${
                      isLightUi 
                        ? 'bg-slate-50/50 border-slate-100' 
                        : isMidnightUi
                          ? 'bg-zinc-950/40 border-zinc-900'
                          : isGrayUi
                            ? 'bg-[#41484f]/40 border-slate-600/40'
                            : 'bg-[#242b35] border-slate-800/60'
                    }`}>
                      <MapPin className="h-5 w-5 text-indigo-400 mb-2" />
                      <div className={`font-bold text-sm ${panelHeadingClass}`}>
                        {language === 'pl' ? 'Wyszukiwanie przystanków' : (language === 'cs' ? 'Vyhledávání zastávek' : 'Search stops')}
                      </div>
                      <div className={`text-xs mt-1 ${panelSubTextClass}`}>
                        {language === 'pl' ? 'Wpisz nazwę lub kod przystanku (np. Dworzec Główny, 01).' : (language === 'cs' ? 'Zadejte název nebo kód zastávky (např. Dworzec Główny, 01).' : 'Type stop name or code (e.g. Dworzec Główny, 01).')}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Search Results state */
                (() => {
                  const query = String(debouncedModalSearchVal || '').toLowerCase().trim();
                  
                  if (!query) {
                    return null;
                  }

                  // 1. Filter Lines
                  const matchedLines = Object.values(LINES || {}).filter(line => {
                    if (!line) return false;
                    const formatted = formatLineName(line.id || '');
                    if (formatted.length === 5) return false;
                    const lineNameStr = String(line.name || '').toLowerCase();
                    const originStr = String(line.origin || '').toLowerCase();
                    const destStr = String(line.destination || '').toLowerCase();
                    return lineNameStr.includes(query) || originStr.includes(query) || destStr.includes(query);
                  });

                  // 2. Filter Live Vehicles
                  const matchedVehicles = (vehicles || []).filter(v => {
                    if (!v) return false;
                    const formatted = formatLineName(v.lineId || '');
                    if (formatted.length === 5) return false;
                    
                    const sideStr = String(v.sideNumber || '').toLowerCase();
                    const modelStr = String(v.model || '').toLowerCase();
                    const isOstVehicle = v.cityName === "Ostrawa" || v.cityName === "Ostrava" || v.regionId === "ostrava" || String(v.id || "").startsWith("OST_") || String(v.id || "").startsWith("OSTRAVA_");
                    const spec = v.sideNumber ? (isOstVehicle ? getOstravaVehicleSpecs(String(v.sideNumber), v) : getVehicleSpecs(String(v.sideNumber), v)) : null;
                    const specModelStr = String(spec?.model || '').toLowerCase();
                    const specBrandStr = String(spec?.brand || '').toLowerCase();
                    const brigadeStr = String(v.brigade || '').toLowerCase();
                    const dirStr = String(v.direction || '').toLowerCase();

                    const matchesSideNumber = sideStr.includes(query);
                    const matchesModel = modelStr.includes(query) || specModelStr.includes(query);
                    const matchesBrand = specBrandStr.includes(query);
                    const matchesBrigade = brigadeStr.includes(query);
                    const matchesDirection = dirStr.includes(query);
                    return matchesSideNumber || matchesModel || matchesBrand || matchesBrigade || matchesDirection;
                  });

                  // 2b. Filter Offline / Last Active Vehicles from Database (History Store & VEHICLE_SPECS_DATABASE)
                  const historyCache = getLocalHistoryCache();
                  const matchedOfflineVehicles: VehicleLastSeen[] = [];
                  const onlineSides = new Set(matchedVehicles.map(v => String(v.sideNumber || '').trim().replace('#', '')));
                  const cleanQuery = String(query || '').replace('#', '').trim();

                  if (cleanQuery) {
                    // Check history store cache first
                    Object.values(historyCache || {}).forEach(rec => {
                      if (!rec || !rec.sideNumber) return;
                      const cleanSide = String(rec.sideNumber).trim().replace('#', '');
                      if (!onlineSides.has(cleanSide)) {
                        const recModel = String(rec.model || '').toLowerCase();
                        const recLine = String(rec.line || '').toLowerCase();
                        if (
                          cleanSide.toLowerCase().includes(cleanQuery) ||
                          recModel.includes(query) ||
                          recLine.includes(query)
                        ) {
                          matchedOfflineVehicles.push(rec);
                          onlineSides.add(cleanSide);
                        }
                      }
                    });

                    // Check VEHICLE_SPECS_DATABASE
                    if (Array.isArray(VEHICLE_SPECS_DATABASE)) {
                      VEHICLE_SPECS_DATABASE.forEach(v => {
                        if (!v || !v.sideNumber) return;
                        const cleanSide = String(v.sideNumber).trim().replace('#', '');
                        if (!onlineSides.has(cleanSide)) {
                          const vBrand = String(v.brand || '').toLowerCase();
                          const vModel = String(v.model || '').toLowerCase();
                          if (
                            cleanSide.toLowerCase().includes(cleanQuery) ||
                            vModel.includes(query) ||
                            vBrand.includes(query)
                          ) {
                            matchedOfflineVehicles.push({
                              sideNumber: cleanSide,
                              line: '?',
                              brigade: '?',
                              headsign: 'Zajezdnia / Brak sygnału',
                              lastSeen: 'Brak aktywnego sygnału dzisiaj',
                              timestamp: 0,
                              status: 'offline',
                              model: `${v.brand || ''} ${v.model || ''}`.trim() || 'Pojazd',
                              brand: v.brand || '',
                              type: (v.type as any) || 'bus',
                              operator: v.carrier || ''
                            });
                            onlineSides.add(cleanSide);
                          }
                        }
                      });
                    }
                  }

                  // 3. Filter Stops
                  const seenSearchStops = new Set<string>();
                  const matchedStops = Object.values(stopsList || {}).filter(stop => {
                    if (!stop) return false;
                    const stopNameStr = String(stop.name || '').toLowerCase();
                    const stopCodeStr = String(stop.stopCode || '').toLowerCase();
                    const matches = stopNameStr.includes(query) || stopCodeStr.includes(query);
                    if (!matches) return false;

                    const coordKey = `${Number(stop.lat).toFixed(5)}_${Number(stop.lng).toFixed(5)}_${(stop.name || '').trim().toLowerCase()}`;
                    if (seenSearchStops.has(coordKey)) return false;
                    seenSearchStops.add(coordKey);
                    return true;
                  });

                  const totalCount = matchedLines.length + matchedVehicles.length + matchedOfflineVehicles.length + matchedStops.length;

                  if (totalCount === 0) {
                    return (
                      <div className="flex flex-col items-center justify-center text-center py-12 text-slate-400">
                        <Info className="h-8 w-8 text-slate-500 mb-2" />
                        <div className="font-bold text-sm">
                          {language === 'pl' ? 'Brak wyników' : (language === 'cs' ? 'Žádné výsledky' : 'No results found')}
                        </div>
                        <div className="text-xs mt-1">
                          {language === 'pl' 
                            ? `Brak dopasowań dla wyrażenia: "${debouncedModalSearchVal}"` 
                            : (language === 'cs' ? `Žádné shody pro: "${debouncedModalSearchVal}"` : `No matches for: "${debouncedModalSearchVal}"`)}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-5 text-left">
                      {/* Lines Matches */}
                      {matchedLines.length > 0 && (
                        <div>
                          <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-2 px-1">
                            {language === 'pl' ? 'Linie' : (language === 'cs' ? 'Linky' : 'Lines')} ({matchedLines.length})
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {matchedLines.map((line, idx) => (
                              <button
                                key={`${line.id}-${idx}`}
                                onClick={() => {
                                  onSelectLine(line.id);
                                  handleCloseSearchModal();
                                }}
                                className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-colors text-left cursor-pointer font-bold ${
                                  isLightUi 
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800' 
                                    : 'bg-[#242b35] hover:bg-[#2c3541] border-slate-800/40 text-slate-100'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div 
                                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-white text-xs font-black uppercase shrink-0" 
                                    style={{ backgroundColor: line.color || '#bd202e' }}
                                  >
                                    {line.type === 'tram' ? (
                                      <svg className="h-3.5 w-3.5 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                                      </svg>
                                    ) : (
                                      <i className="fa-solid fa-bus-simple h-3.5 w-3.5 text-white"></i>
                                    )}
                                    <span>{line.name}</span>
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span className={`text-xs font-bold truncate ${isLightUi ? 'text-slate-800' : 'text-slate-100'}`}>
                                      {line.origin} – {line.destination}
                                    </span>
                                    <span className={`text-[10px] mt-0.5 capitalize ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                                      {language === 'pl' 
                                        ? (line.type === 'tram' ? 'Tramwaj' : line.type === 'train' ? 'Pociąg' : 'Autobus') 
                                        : (language === 'cs' 
                                          ? (line.type === 'tram' ? 'Tramvaj' : line.type === 'train' ? 'Vlak' : 'Autobus') 
                                          : line.type)}
                                    </span>
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Vehicles Matches */}
                      {matchedVehicles.length > 0 && (
                        <div>
                          <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-2 px-1">
                            {language === 'pl' ? 'Pojazdy na mapie' : (language === 'cs' ? 'Vozidla na mapě' : 'Vehicles on map')} ({matchedVehicles.length})
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {matchedVehicles.map((v, idx) => {
                              const line = LINES[v.lineId];
                              const spec = getVehicleSpecs(v.sideNumber, v);
                              const lineName = line?.name || v.lineId;
                              return (
                                <button
                                  key={`${v.id}-${idx}`}
                                  onClick={() => {
                                    setSelectedVehicle(v);
                                    onSelectVehicleId?.(v.id);
                                    if (mapRef.current) {
                                      const offsetCoords = getOffsetLatLng(v.lat, v.lng, panelHeight / 2);
                                      safeSetView(offsetCoords, 16, { animate: true });
                                    }
                                    handleCloseSearchModal();
                                  }}
                                  className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition-colors text-left cursor-pointer font-bold ${
                                    isLightUi 
                                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800' 
                                      : 'bg-[#242b35] hover:bg-[#2c3541] border-slate-800/40 text-slate-100'
                                  }`}
                                >
                                  {/* Line badge */}
                                  <div 
                                    className="px-2.5 py-1.5 rounded-xl text-white text-[11px] font-black tracking-wide flex items-center justify-center gap-1 shrink-0 min-w-[54px]"
                                    style={{ backgroundColor: line?.color || (v.type === 'tram' ? '#F7941F' : '#bd202e') }}
                                  >
                                    {v.type === 'tram' ? (
                                      <svg className="h-3 w-3 text-white" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                                      </svg>
                                    ) : (
                                      <i className="fa-solid fa-bus-simple h-3 w-3 text-white"></i>
                                    )}
                                    <span>{lineName}{v.brigade ? `/${v.brigade}` : ''}</span>
                                  </div>

                                  <div className="flex flex-col flex-1 min-w-0">
                                    <span className={`text-xs font-bold truncate ${isLightUi ? 'text-slate-800' : 'text-slate-100'}`}>
                                      {getVehicleDirectionName(v, language)}
                                    </span>
                                    <span className={`text-[10px] mt-0.5 flex items-center gap-1.5 truncate ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                                      <Accessibility className={`h-3.5 w-3.5 shrink-0 ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`} />
                                      <Snowflake className={`h-3.5 w-3.5 shrink-0 ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`} />
                                      <span className="truncate">#{v.sideNumber} • {v.model || spec?.model || 'Transit Vehicle'}</span>
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Offline / History Vehicles Matches (Image 1 Layout) */}
                      {matchedOfflineVehicles.length > 0 && (
                        <div>
                          <div className="text-xs font-bold text-sky-400 uppercase tracking-wider mb-2 px-1 flex items-center justify-between">
                            <span>{language === 'pl' ? 'Pojazdy w bazie (Brak sygnału / Offline)' : 'Vehicles in database (Offline)'} ({matchedOfflineVehicles.length})</span>
                          </div>
                          <div className="grid grid-cols-1 gap-3">
                            {matchedOfflineVehicles.map((offVeh, idx) => {
                              const isTram = offVeh.type === 'tram';
                              return (
                                <div
                                  key={`off-${offVeh.sideNumber}-${idx}`}
                                  className={`p-4 rounded-2xl border transition-all flex flex-col gap-3 ${
                                    isLightUi 
                                      ? 'bg-slate-50 border-slate-200 text-slate-800' 
                                      : 'bg-[#242b35] border-slate-800/60 text-slate-100'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="h-11 w-11 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0 shadow-sm">
                                        {isTram ? (
                                          <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
                                            <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                                          </svg>
                                        ) : (
                                          <i className="fa-solid fa-bus-simple text-base"></i>
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-sm font-black tracking-tight text-sky-400 flex items-center gap-2">
                                          <span>Nr taborowy {offVeh.sideNumber}</span>
                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/20 text-rose-400 font-bold uppercase shrink-0">
                                            Brak sygnału
                                          </span>
                                        </div>
                                        <div className="text-xs font-bold text-slate-400 mt-0.5 truncate">
                                          {offVeh.model || 'Pojazd'}
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Details Grid matching Image 1 */}
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-700/20">
                                    <div>
                                      <span className="text-[11px] font-bold text-slate-400 block">Ostatni sygnał GPS:</span>
                                      <span className="font-black text-slate-200">
                                        {offVeh.line && offVeh.line !== '?' ? `${offVeh.line}, brygada ${offVeh.brigade || '1'}` : 'Brak aktualnego kursu'}
                                      </span>
                                      <div className="text-[11px] italic text-slate-400 mt-0.5 font-medium">
                                        {offVeh.lastSeen || 'Nieznany czas'}
                                      </div>
                                    </div>

                                    <div>
                                      <span className="text-[11px] font-bold text-slate-400 block">Ostatnia lokalizacja GPS:</span>
                                      <div className="flex items-center gap-1.5 mt-1">
                                        <MapPin className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                                        <span className="font-bold text-slate-300 truncate">
                                          {offVeh.stopName || (offVeh.lat ? `${offVeh.lat.toFixed(4)}, ${offVeh.lng?.toFixed(4)}` : 'Zajezdnia / brak GPS')}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Interactive Location Preview Button */}
                                  {offVeh.lat && offVeh.lng && (
                                    <button
                                      onClick={() => {
                                        if (mapRef.current) {
                                          safeSetView([offVeh.lat!, offVeh.lng!], 16, { animate: true });
                                        }
                                        handleCloseSearchModal();
                                      }}
                                      className="w-full mt-1 py-2 px-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-sky-400 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                    >
                                      <Compass className="h-3.5 w-3.5" />
                                      <span>Pokaż ostatnią pozycję na mapie</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Stops Matches */}
                      {matchedStops.length > 0 && (
                        <div>
                          <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-2 px-1">
                            {language === 'pl' ? 'Przystanki' : (language === 'cs' ? 'Zastávky' : 'Stops')} ({matchedStops.length})
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {matchedStops.slice(0, 40).map((stop, idx) => (
                              <button
                                key={`${stop.id}-${idx}`}
                                onClick={() => {
                                  setFollowing(false);
                                  onSelectStop(stop);
                                  if (mapRef.current) {
                                    const currentZoom = Math.max(mapRef.current.getZoom(), 16);
                                    const offsetCoords = getOffsetLatLng(stop.lat, stop.lng, 80);
                                    safeSetView(offsetCoords, currentZoom, { animate: true });
                                  }
                                  handleCloseSearchModal();
                                }}
                                className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-colors text-left cursor-pointer font-bold ${
                                  isLightUi 
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800' 
                                    : 'bg-[#242b35] hover:bg-[#2c3541] border-slate-800/40 text-slate-100'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <MapPin className="h-4 w-4 text-indigo-400 shrink-0" />
                                  {isStopOnDemand(stop, selectedVehicle?.lineId || selectedCourse?.routeId || selectedLineId, stops) && <PulsingHandIcon className="w-3.5 h-3.5" />}
                                  <div className="flex flex-col min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className={`text-xs font-bold truncate ${isLightUi ? 'text-slate-800' : 'text-slate-100'}`}>
                                        {stop.name}
                                      </span>
                                      {(stop.cityName || stop.zoneId) && (
                                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-medium shrink-0 ${
                                          isLightUi ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-slate-300 border border-slate-700/50'
                                        }`}>
                                          {stop.cityName || stop.zoneId}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                {shouldDisplayStopCode(stop.stopCode) && (
                                                                    <span className={`${isLightUi ? "bg-slate-100 text-slate-600 border-slate-200" : "bg-slate-800 text-slate-300 border-slate-700/50"} text-[10px] px-1.5 py-0.5 rounded font-mono font-bold shrink-0 border`}>
                                    {stop.stopCode}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })())}
            </div>
          </div>
        </div>
    </div>
  );
};


