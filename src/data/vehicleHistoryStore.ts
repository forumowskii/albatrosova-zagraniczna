import { ref, set as dbSet, get as dbGet, onValue } from 'firebase/database';
import { rtdb } from '../firebase';
import { Vehicle } from './transitData';

export interface VehicleLastSeen {
  sideNumber: string;
  line: string;
  brigade: string;
  headsign: string;
  lastSeen: string; // e.g. "2026-07-22 15:30:00"
  timestamp: number;
  lat?: number;
  lng?: number;
  stopName?: string;
  status: 'online' | 'offline';
  model?: string;
  brand?: string;
  type?: 'bus' | 'tram' | 'metro' | 'train';
  operator?: string;
}

// In-memory local client cache for fast lookup
const clientHistoryCache: Record<string, VehicleLastSeen> = {};

/**
 * Sync active vehicles array to Realtime Database and local client history cache
 */
export async function syncLiveVehiclesToHistory(vehicles: Vehicle[]) {
  if (!vehicles || vehicles.length === 0) return;

  const todayStr = new Date().toISOString().split('T')[0];
  const nowTs = Date.now();
  const timeStr = new Date().toLocaleString('pl-PL', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).replace(',', '');

  for (const v of vehicles) {
    const sideNum = String(v.sideNumber || v.id || '').trim().replace('#', '');
    if (!sideNum || sideNum === '?') continue;

    const record: VehicleLastSeen = {
      sideNumber: sideNum,
      line: v.lineId || '?',
      brigade: v.brigade || '?',
      headsign: (v as any).destination || (v as any).headsign || 'Trasa',
      lastSeen: timeStr,
      timestamp: nowTs,
      lat: v.lat,
      lng: v.lng,
      status: 'online',
      model: v.model || 'Pojazd',
      brand: (v as any).brand || '',
      type: v.type || 'bus',
      operator: v.operator || v.carrier || ''
    };

    clientHistoryCache[sideNum] = record;

    // Write to Firebase Realtime Database asynchronously
    try {
      if (rtdb) {
        dbSet(ref(rtdb, `vehicle_last_seen/${sideNum}`), record).catch(() => {});
        dbSet(ref(rtdb, `daily_vehicles/${todayStr}/${sideNum}`), record).catch(() => {});
      }
    } catch (err) {
      // ignore
    }
  }
}

/**
 * Fetch last seen record for a side number from server or Firebase RTDB
 */
export async function fetchVehicleLastSeen(sideNumber: string): Promise<VehicleLastSeen | null> {
  const cleanSide = String(sideNumber).trim().replace('#', '');
  if (!cleanSide) return null;

  // 1. Check local client cache
  if (clientHistoryCache[cleanSide]) {
    return clientHistoryCache[cleanSide];
  }

  // 2. Fetch from backend server API
  try {
    const res = await fetch(`/api/vehicle-last-seen?sideNumber=${encodeURIComponent(cleanSide)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.vehicle) {
        clientHistoryCache[cleanSide] = data.vehicle;
        return data.vehicle;
      }
    }
  } catch (err) {
    console.warn(`Failed to fetch last seen for ${cleanSide} from server API:`, err);
  }

  // 3. Fallback to Firebase Realtime Database
  try {
    if (rtdb) {
      const snapshot = await dbGet(ref(rtdb, `vehicle_last_seen/${cleanSide}`));
      if (snapshot.exists()) {
        const val = snapshot.val();
        clientHistoryCache[cleanSide] = val;
        return val;
      }
    }
  } catch (err) {
    console.warn(`Failed to fetch last seen for ${cleanSide} from RTDB:`, err);
  }

  return null;
}

/**
 * Get all cached or fetched vehicle history records
 */
export function getLocalHistoryCache(): Record<string, VehicleLastSeen> {
  return clientHistoryCache;
}
