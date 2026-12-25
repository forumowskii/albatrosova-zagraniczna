import { ref, get, set } from 'firebase/database';
import { rtdb } from '../firebase';
import { Vehicle, getVehicleSpecs, formatVehicleBrandModel } from '../data/transitData';

// Helper to get local time for the served cities (all in the CET/CEST zone)
export const getLocalTime = (): Date => {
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
      hourCycle: 'h23'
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

// Helper to format a Date as YYYY-MM-DD
export const formatDateStr = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper to get yesterday's date string
export const getYesterdayStr = (todayStr: string): string => {
  try {
    const parts = todayStr.split('-').map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    date.setDate(date.getDate() - 1);
    return formatDateStr(date);
  } catch (e) {
    return todayStr;
  }
};

// Helper to extract clean vehicle side number (e.g. "OST_2222" -> "2222")
export const cleanSideNumber = (sideNumber: string | number | undefined | null): string => {
  if (sideNumber === undefined || sideNumber === null) return '';
  const str = String(sideNumber).trim();
  if (str.includes('_')) {
    const parts = str.split('_');
    return parts[parts.length - 1].trim();
  }
  return str;
};

// Helper to determine the operator code for a vehicle (e.g. "PID", "DPO", "ATAC", "ATM", "WL")
export const getCompanyCodeForVehicle = (v: any, operator?: string): string => {
  if (!v) return '';

  const company = String(v.companyCode || v.companyId || v.companyID || v.company || v.company_code || '').trim();
  if (company) return company.toUpperCase();

  const organizer = String(v.organizerCode || v.organizerId || v.organizerID || v.organizer || v.organizer_code || '').trim();
  if (organizer) return organizer.toUpperCase();

  // Prefixed id / side number, e.g. "PRG_1234", "OST_2222", "WIEN_300"
  const rawId = String(v.id || v.sideNumber || v.vehicleCode || '').trim();
  if (rawId.includes('_')) {
    const prefix = rawId.split('_')[0].trim();
    if (prefix && /^[A-Za-z]+$/.test(prefix)) return prefix.toUpperCase();
  }

  const op = String(operator || v.operator || v.carrier || '').trim();
  if (op) {
    return op
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '')
      .toUpperCase()
      .slice(0, 12);
  }

  return '';
};

// Helper to generate the unique identifier for storage: e.g. "DPO_2222"
export const getVehicleUniqueKey = (v: any, operator?: string): string => {
  const company = getCompanyCodeForVehicle(v, operator);
  const cleanSide = cleanSideNumber(v.sideNumber || v.vehicleCode || v.id);
  return company ? `${company}_${cleanSide}` : cleanSide;
};

// Helper to check if two vehicle objects represent the exact same physical vehicle
export const isSameVehicle = (v1: any, v2: any): boolean => {
  if (!v1 || !v2) return false;

  const key1 = v1.vehicleKey || getVehicleUniqueKey(v1);
  const key2 = v2.vehicleKey || getVehicleUniqueKey(v2);
  if (key1 && key2 && key1.includes('_') && key2.includes('_')) return key1 === key2;

  const side1 = cleanSideNumber(v1.sideNumber || v1.vehicleCode || v1.id || '');
  const side2 = cleanSideNumber(v2.sideNumber || v2.vehicleCode || v2.id || '');
  if (!side1 || !side2 || side1 !== side2) return false;

  const op1 = v1.operator || v1.carrier || '';
  const op2 = v2.operator || v2.carrier || '';
  if (op1 && op2) return op1 === op2;

  return true;
};

export async function trackCoWyjechalo(vehiclesList: Vehicle[]) {
  try {
    const pDate = getLocalTime();
    const dateStr = formatDateStr(pDate);
    const timeStr = `${String(pDate.getHours()).padStart(2, '0')}:${String(pDate.getMinutes()).padStart(2, '0')}`;

    // Map active, real-GPS vehicles of the currently served foreign city
    const activeValid = vehiclesList.filter(v => {
      if (!v) return false;
      if (v.isOffline || (v as any).isNoGps || (v as any).isGpsOffline) return false;
      const idStr = String(v.id || '');
      if (
        idStr.startsWith('SIM_') ||
        idStr.startsWith('SIM_V_') ||
        idStr.includes('simulation') ||
        idStr.includes('tourist')
      ) {
        return false;
      }
      return true;
    }).map(v => {
      const sideNum = cleanSideNumber(String(v.sideNumber || '').trim());
      if (!sideNum) return null;

      const specs = getVehicleSpecs(sideNum, v);
      const model = formatVehicleBrandModel(specs.brand, specs.model);
      const vYear = specs.year && specs.year !== 0 ? specs.year : 0;
      const operator = String((v as any).operator || v.carrier || specs.carrier || 'Operator').trim();

      const finalCompanyCode = getCompanyCodeForVehicle(v, operator);
      const vehicleKey = finalCompanyCode ? `${finalCompanyCode}_${sideNum}` : sideNum;

      const brigadeId = (() => {
        const line = String(v.lineId || '').trim().replace(/#/g, '');
        const brig = String(v.brigade || '').trim().replace(/#/g, '');
        if (!line) return brig;
        if (!brig) return line;
        const paddedBrig = /^\d+$/.test(brig) ? brig.padStart(2, '0') : brig;
        return `${line}-${paddedBrig}`;
      })();

      return {
        companyCode: finalCompanyCode,
        vehicleKey,
        sideNumber: sideNum,
        model,
        year: vYear,
        operator,
        brigadeId
      };
    }).filter(Boolean) as Array<{
      companyCode: string;
      vehicleKey: string;
      sideNumber: string;
      model: string;
      year: number;
      operator: string;
      brigadeId: string;
    }>;

    if (activeValid.length === 0) {
      return;
    }

    // Finalize yesterday's document if it exists and is not finalized
    const yesterdayStr = getYesterdayStr(dateStr);
    const yesterdayRef = ref(rtdb, `co_wyjechalo/${yesterdayStr}`);
    const yesterdaySnap = await get(yesterdayRef);
    if (yesterdaySnap.exists()) {
      const yData = yesterdaySnap.val();
      if (!yData.finalized) {
        await set(ref(rtdb, `co_wyjechalo/${yesterdayStr}/finalized`), true);
      }
    }

    // Load or create today's document
    const docRef = ref(rtdb, `co_wyjechalo/${dateStr}`);
    const docSnap = await get(docRef);

    let existingVehicles: any[] = [];
    if (docSnap.exists()) {
      const data = docSnap.val();
      existingVehicles = data.vehicles || [];
    }

    const getGapMinutes = (t1: string, t2: string) => {
      const [h1, m1] = t1.split(':').map(Number);
      const [h2, m2] = t2.split(':').map(Number);
      return (h2 * 60 + m2) - (h1 * 60 + m1);
    };

    // Merge active vehicles using unique operator-based identification
    activeValid.forEach(act => {
      const actKey = act.vehicleKey;

      let vEntry = existingVehicles.find(ev => {
        const evSide = cleanSideNumber(ev.sideNumber);
        if (ev.vehicleKey && actKey && ev.vehicleKey === actKey) return true;
        if (ev.companyCode && act.companyCode && ev.companyCode === act.companyCode && evSide === act.sideNumber) return true;
        if (ev.operator && act.operator && ev.operator === act.operator && evSide === act.sideNumber) return true;
        return false;
      });

      if (!vEntry) {
        existingVehicles.push({
          companyCode: act.companyCode,
          vehicleKey: actKey,
          sideNumber: act.sideNumber,
          model: act.model,
          year: act.year,
          operator: act.operator,
          brigades: [
            {
              brigadeId: act.brigadeId,
              from: timeStr,
              to: timeStr
            }
          ]
        });
      } else {
        if (!vEntry.companyCode && act.companyCode) vEntry.companyCode = act.companyCode;
        if (!vEntry.vehicleKey && actKey) vEntry.vehicleKey = actKey;
        vEntry.sideNumber = act.sideNumber;
        if (act.operator && !vEntry.operator) vEntry.operator = act.operator;
        if (act.model && act.model !== 'N/A' && (vEntry.model === 'N/A' || !vEntry.model)) {
          vEntry.model = act.model;
        }
        if (act.year && act.year !== 0 && !vEntry.year) {
          vEntry.year = act.year;
        }

        const brigadesList = vEntry.brigades || [];
        if (brigadesList.length === 0) {
          brigadesList.push({ brigadeId: act.brigadeId, from: timeStr, to: timeStr });
        } else {
          const lastRun = brigadesList[brigadesList.length - 1];
          if (lastRun.brigadeId === act.brigadeId) {
            const gap = getGapMinutes(lastRun.to, timeStr);
            if (gap >= 0) lastRun.to = timeStr;
          } else {
            brigadesList.push({ brigadeId: act.brigadeId, from: timeStr, to: timeStr });
          }
        }
        vEntry.brigades = brigadesList;
      }
    });

    await set(docRef, {
      date: dateStr,
      lastUpdated: Date.now(),
      finalized: false,
      vehicles: existingVehicles
    });

    await set(ref(rtdb, `co_wyjechalo_dates/${dateStr}`), true);
  } catch (err) {
    console.error('[CoWyjechalo Tracker] Error updating live tracker in Realtime Database:', err);
  }
}
