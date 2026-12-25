import { TransitStop, STOPS, FRIENDLY_STOPS_MAP } from '../data/transitData';

export function normalizeStopSearchName(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function findMatchingStopForMerge(
  stopLat: number,
  stopLng: number,
  stopName: string,
  stopCode: string | undefined,
  existingStops: Record<string, TransitStop>
): TransitStop | null {
  const normName = normalizeStopSearchName(stopName);
  const cleanCode = stopCode ? String(stopCode).trim().replace(/^0+/, '') : '';

  // Look through existing stops to find matching physical stop
  for (const existing of Object.values(existingStops)) {
    if (!existing || typeof existing.lat !== 'number' || typeof existing.lng !== 'number') continue;
    if (existing.isMergedAlias) continue;

    const dist = calculateDistanceMeters(stopLat, stopLng, existing.lat, existing.lng);

    // If within 15 meters, almost certainly the exact same physical pole
    if (dist < 18) {
      return existing;
    }

    // If within 95 meters, check name and stop code
    if (dist < 95) {
      const existingNorm = normalizeStopSearchName(existing.name);
      const existingCode = existing.stopCode ? String(existing.stopCode).trim().replace(/^0+/, '') : '';

      // Match by normalized name
      if (existingNorm && normName && (existingNorm === normName || existingNorm.includes(normName) || normName.includes(existingNorm))) {
        // If both have stopCode, they must match (e.g. 01 vs 01)
        if (cleanCode && existingCode) {
          if (cleanCode === existingCode) {
            return existing;
          }
        } else {
          // If code not conflicting and distance is reasonable (< 60m)
          if (dist < 60) {
            return existing;
          }
        }
      }
    }
  }

  return null;
}

export function cleanStopNameAndCode(rawName: string, existingCode?: string): { name: string; stopCode?: string } {
  if (!rawName) return { name: '', stopCode: existingCode };
  const trimmed = rawName.trim();
  
  // Match trailing stop code format: "SPORTOWA 01 4.41", "Meksykańska 01"
  const m = trimmed.match(/^(.*?)\s+(\d{1,3})(?:\s+[\(\[]?[\d\.]+[\]\)]?)?\s*$/);
  if (m) {
    const cleanName = m[1].trim();
    const code = m[2]; // e.g. "01"
    return { name: cleanName, stopCode: code };
  }
  
  // Match trailing decimal technical code like "SPORTOWA 4.41"
  const m2 = trimmed.match(/^(.*?)\s+[\(\[]?(\d+\.\d+)[\)\]]?\s*$/);
  if (m2) {
    return { name: m2[1].trim(), stopCode: existingCode };
  }
  
  return { name: trimmed, stopCode: existingCode };
}

export function getStopObject(
  sId: string | number | null | undefined,
  stops?: Record<string, TransitStop> | null,
  customStops?: Record<string, TransitStop> | null
): TransitStop | null {
  if (sId === null || sId === undefined) return null;
  const rawId = String(sId).trim();
  if (!rawId) return null;

  // 1. Direct key lookups in provided dictionaries & preseeded databases
  if (customStops && customStops[rawId]) return customStops[rawId];
  if (stops && stops[rawId]) return stops[rawId];
  if (STOPS && STOPS[rawId]) return STOPS[rawId];
  if (FRIENDLY_STOPS_MAP && FRIENDLY_STOPS_MAP[rawId]) return FRIENDLY_STOPS_MAP[rawId];

  // 2. Strip leading zeros (e.g., "0344" -> "344")
  const cleanId = rawId.replace(/^0+/, '');
  if (cleanId && cleanId !== rawId) {
    if (customStops && customStops[cleanId]) return customStops[cleanId];
    if (stops && stops[cleanId]) return stops[cleanId];
    if (STOPS && STOPS[cleanId]) return STOPS[cleanId];
    if (FRIENDLY_STOPS_MAP && FRIENDLY_STOPS_MAP[cleanId]) return FRIENDLY_STOPS_MAP[cleanId];
  }

  // 3. Pad leading zeros (e.g. "344" -> "0344", "00344")
  const padded4 = rawId.padStart(4, '0');
  const padded5 = rawId.padStart(5, '0');
  for (const p of [padded4, padded5]) {
    if (p !== rawId) {
      if (customStops && customStops[p]) return customStops[p];
      if (stops && stops[p]) return stops[p];
      if (STOPS && STOPS[p]) return STOPS[p];
      if (FRIENDLY_STOPS_MAP && FRIENDLY_STOPS_MAP[p]) return FRIENDLY_STOPS_MAP[p];
    }
  }

  // 4. Strip GTFS stop suffix (e.g., "1936_01" -> "1936" or "1936-01" -> "1936")
  const prefixId = rawId.split(/[_|-]/)[0];
  if (prefixId && prefixId !== rawId) {
    const found = getStopObject(prefixId, stops, customStops);
    if (found) return found;
  }

  // 5. Match by stopCode, dbStopId, or id field in dictionaries
  const dicts: (Record<string, TransitStop> | null | undefined)[] = [customStops, stops, STOPS, FRIENDLY_STOPS_MAP];
  for (const dict of dicts) {
    if (!dict) continue;
    const match = (Object.values(dict) as TransitStop[]).find(
      s => s && (
        String(s.id) === rawId || 
        String(s.id) === cleanId || 
        (s.dbStopId && (String(s.dbStopId) === rawId || String(s.dbStopId) === cleanId)) ||
        String(s.stopCode) === rawId || 
        String(s.stopCode) === cleanId
      )
    );
    if (match) return match;
  }

  return null;
}

export function getStopName(
  sId: string | number | null | undefined,
  stops?: Record<string, TransitStop> | null,
  customStops?: Record<string, TransitStop> | null,
  fallbackPrefix: string = 'Przystanek'
): string {
  const obj = getStopObject(sId, stops, customStops);
  if (obj && obj.name) return obj.name;
  return sId ? `${fallbackPrefix} ${sId}` : 'Nieznany przystanek';
}


