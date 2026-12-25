export interface CustomMainVehicle {
  id: string;
  sideNumber: string;
  line: string;
  brigade?: string;
  type: 'tram' | 'bus' | 'trolleybus' | 'train';
  carrier?: string;
  prefix?: string;
  model: string;
  year?: string;
  status: string;
  image?: string;
  useFirebasePhoto?: boolean;
  vehicleId?: string;
  active?: boolean;
  selectedForFilter?: boolean;
}

export interface TrackedRangeItem {
  id: string;
  prefix?: string; // np. "PRG_", "OST_", "RM_", "MIL_", "WIEN_" lub własny
  carrier?: string; // np. "DPP Praha", "DPO Ostrava", "ATAC Roma", etc.
  type?: 'range' | 'list'; // 'range' (od - do) or 'list' (po przecinku)
  from?: string; // np. "1001"
  to?: string; // np. "1050"
  numbers?: string; // np. "1001-1050" or "272, 302, 1006"
  label?: string; // np. "Pesa Swing", "Zabytkowe tramwaje", "Solaris IV"
  enabled?: boolean;
}

export const CARRIER_PREFIX_OPTIONS = [
  { prefix: '', label: 'Brak przedrostka (Same numery boczne)', carrier: 'Wszystkie / Dowolny' },
  { prefix: 'PRG_', label: 'PRG_ • Praha (PID / DPP)', carrier: 'DPP Praha' },
  { prefix: 'OST_', label: 'OST_ • Ostrava (DPO)', carrier: 'DPO Ostrava' },
  { prefix: 'RM_', label: 'RM_ • Roma (ATAC)', carrier: 'ATAC Roma' },
  { prefix: 'MIL_', label: 'MIL_ • Milano (ATM)', carrier: 'ATM Milano' },
  { prefix: 'WIEN_', label: 'WIEN_ • Wien (Wiener Linien)', carrier: 'Wiener Linien' },
  { prefix: 'CUSTOM', label: 'Własny przedrostek...', carrier: 'Inny' }
];

export interface CustomMainButtonPreset {
  id: string;
  name: string;
  buttonLine1: string;
  buttonLine2: string;
  buttonTooltip: string;
  buttonBgFrom: string;
  buttonBgTo: string;
  buttonBorderColor: string;
  buttonTextColor: string;
  buttonGlowColor: string;
  buttonBannerUrl?: string;
  buttonSvgPath?: string;
  buttonSvgScale?: number;
  buttonSvgScaleX?: number;
  buttonSvgSize?: number;
  buttonSvgOffsetX?: number;
  buttonSvgOffsetY?: number;
  buttonWidth?: string;
  buttonHeight?: string;
  buttonBorderRadius?: string;
  buttonHideText?: boolean;
  modalTitle: string;
  modalSubtitle: string;
  modalIcon: string;
  modalDescription?: string;
  headerBannerUrl?: string;
  layoutFormat: 'grid' | 'list' | 'compact' | 'cards';
  scheduleEnabled?: boolean;
  scheduleStartDate?: string;
  scheduleEndDate?: string;
  scheduleDaysOfWeek?: number[]; // 0=Sun, 1=Mon ... 6=Sat
  trackedRangesEnabled?: boolean;
  trackedVehicleNumbers?: string;
  trackedRanges?: TrackedRangeItem[];
  customVehiclesEnabled?: boolean;
  customVehicles?: CustomMainVehicle[];
}

export interface CustomMainButtonConfig {
  enabled: boolean;
  buttonLine1: string;
  buttonLine2: string;
  buttonTooltip: string;
  buttonBgFrom: string;
  buttonBgTo: string;
  buttonBorderColor: string;
  buttonTextColor: string;
  buttonGlowColor: string;
  buttonBannerUrl?: string;
  buttonSvgPath?: string;
  buttonSvgScale?: number;
  buttonSvgScaleX?: number;
  buttonSvgSize?: number;
  buttonSvgOffsetX?: number;
  buttonSvgOffsetY?: number;
  buttonWidth?: string;
  buttonHeight?: string;
  buttonBorderRadius?: string;
  buttonHideText?: boolean;
  modalTitle: string;
  modalSubtitle: string;
  modalIcon: string;
  modalDescription?: string;
  headerBannerUrl?: string;
  layoutFormat: 'grid' | 'list' | 'compact' | 'cards';
  customVehiclesEnabled: boolean;
  customVehicles: CustomMainVehicle[];
  trackedRangesEnabled?: boolean;
  trackedVehicleNumbers?: string;
  trackedRanges?: TrackedRangeItem[];
  customPresets?: CustomMainButtonPreset[];
  scheduleEnabled?: boolean;
  scheduleStartDate?: string;
  scheduleEndDate?: string;
  scheduleDaysOfWeek?: number[];
  customVehicleFilterActive?: boolean;
}

export const BUILTIN_PRESETS: CustomMainButtonPreset[] = [];

export function isScheduleActive(item?: {
  scheduleEnabled?: boolean;
  scheduleStartDate?: string;
  scheduleEndDate?: string;
  scheduleDaysOfWeek?: number[];
}): boolean {
  if (!item || item.scheduleEnabled !== true) return true;

  const now = new Date();

  // Check Days of Week if specified
  if (Array.isArray(item.scheduleDaysOfWeek) && item.scheduleDaysOfWeek.length > 0) {
    const currentDay = now.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
    if (!item.scheduleDaysOfWeek.includes(currentDay)) {
      return false;
    }
  }

  // Helper for MM-DD and YYYY-MM-DD
  const curMonth = (now.getMonth() + 1).toString().padStart(2, '0');
  const curDay = now.getDate().toString().padStart(2, '0');
  const todayMMDD = `${curMonth}-${curDay}`;
  const todayYYYYMMDD = `${now.getFullYear()}-${todayMMDD}`;

  if (item.scheduleStartDate && item.scheduleStartDate.trim() !== '') {
    const start = item.scheduleStartDate.trim();
    if (start.length === 5) {
      if (todayMMDD < start) return false;
    } else if (start.length === 10) {
      if (todayYYYYMMDD < start) return false;
    }
  }

  if (item.scheduleEndDate && item.scheduleEndDate.trim() !== '') {
    const end = item.scheduleEndDate.trim();
    if (end.length === 5) {
      if (todayMMDD > end) return false;
    } else if (end.length === 10) {
      if (todayYYYYMMDD > end) return false;
    }
  }

  return true;
}

export function formatScheduleDays(days?: number[], startDate?: string, endDate?: string): string {
  if (!days || days.length === 0) return 'Bez harmonogramu';
  if (days.length === 7) {
    if (startDate || endDate) {
      return `Codziennie (${startDate || '...'} - ${endDate || '...'})`;
    }
    return 'Codziennie';
  }

  const map: Record<number, string> = { 1: 'Pn', 2: 'Wt', 3: 'Śr', 4: 'Czw', 5: 'Pt', 6: 'Sob', 0: 'Nd' };
  
  // Sort days starting with Mon (1..6, 0)
  const sorted = [...days].sort((a, b) => {
    const orderA = a === 0 ? 7 : a;
    const orderB = b === 0 ? 7 : b;
    return orderA - orderB;
  });

  const dayStr = sorted.map(d => map[d] || '').join(', ');

  if (startDate || endDate) {
    return `${dayStr} (${startDate || '...'} - ${endDate || '...'})`;
  }
  return dayStr;
}

export const DEFAULT_MAIN_BUTTON_CONFIG: CustomMainButtonConfig = {
  enabled: true,
  buttonLine1: 'LT',
  buttonLine2: '2026',
  buttonTooltip: 'Podziwiaj miasto z okien zabytków',
  buttonBgFrom: '#5c2d13',
  buttonBgTo: '#3a1c0b',
  buttonBorderColor: '#92400e',
  buttonTextColor: '#ffffff',
  buttonGlowColor: 'rgba(139,69,19,0.7)',
  buttonBannerUrl: '',
  buttonSvgPath: '',
  buttonSvgScale: 1.0,
  buttonSvgScaleX: 1.0,
  buttonSvgSize: 16,
  buttonSvgOffsetX: 0,
  buttonSvgOffsetY: 0,
  buttonWidth: '',
  buttonHeight: '',
  buttonBorderRadius: '',
  buttonHideText: false,
  modalTitle: 'Miasto z okien zabytków',
  modalSubtitle: 'Aktywne składy dzisiaj na liniach',
  modalIcon: '🚃',
  modalDescription: 'Sprawdź wyjątkowe pojazdy specjalne i zabytkowe kursujące dzisiaj po mieście.',
  headerBannerUrl: '',
  layoutFormat: 'grid',
  customVehiclesEnabled: false,
  trackedRangesEnabled: true,
  trackedVehicleNumbers: '',
  trackedRanges: [],
  customVehicles: [],
  customPresets: [],
  scheduleEnabled: false,
  scheduleStartDate: '',
  scheduleEndDate: '',
  scheduleDaysOfWeek: [1, 2, 3, 4, 5, 6, 0]
};

export function serializeRangesToString(ranges?: TrackedRangeItem[]): string {
  if (!Array.isArray(ranges) || ranges.length === 0) return '';
  const parts: string[] = [];
  for (const r of ranges) {
    if (r.enabled === false) continue;
    const pfx = (r.prefix || '').trim();
    if (r.type === 'range' && r.from && r.to) {
      let fromClean = r.from.trim();
      let toClean = r.to.trim();
      if (pfx && fromClean.startsWith(pfx)) fromClean = fromClean.substring(pfx.length);
      if (pfx && toClean.startsWith(pfx)) toClean = toClean.substring(pfx.length);
      parts.push(`${pfx}${fromClean}-${toClean}`);
    } else if (r.numbers) {
      const subParts = r.numbers.split(',').map(s => s.trim()).filter(Boolean);
      for (const sp of subParts) {
        let cleanSp = sp;
        if (cleanSp.includes('_')) {
          cleanSp = cleanSp.substring(cleanSp.lastIndexOf('_') + 1);
        } else if (pfx && cleanSp.startsWith(pfx)) {
          cleanSp = cleanSp.substring(pfx.length);
        }
        parts.push(pfx ? `${pfx}${cleanSp}` : cleanSp);
      }
    } else if (r.from) {
      let fromClean = r.from.trim();
      if (pfx && fromClean.startsWith(pfx)) fromClean = fromClean.substring(pfx.length);
      parts.push(pfx ? `${pfx}${fromClean}` : fromClean);
    }
  }
  return parts.join(', ');
}

export function parseStringToRanges(str: string): TrackedRangeItem[] {
  if (!str || !str.trim()) return [];
  const parts = str.split(',').map(s => s.trim()).filter(Boolean);
  const items: TrackedRangeItem[] = [];

  // Sort known options by prefix length descending to match multi-char prefixes first
  const sortedOptions = [...CARRIER_PREFIX_OPTIONS].filter(opt => opt.prefix && opt.prefix !== 'CUSTOM').sort((a, b) => b.prefix.length - a.prefix.length);

  for (let idx = 0; idx < parts.length; idx++) {
    const raw = parts[idx];
    let detectedPrefix = '';
    let body = raw;

    const matchedKnown = sortedOptions.find(opt => raw.startsWith(opt.prefix));
    if (matchedKnown && matchedKnown.prefix) {
      detectedPrefix = matchedKnown.prefix;
      body = raw.substring(detectedPrefix.length);
    } else if (raw.includes('_')) {
      const underscoreIdx = raw.lastIndexOf('_');
      detectedPrefix = raw.substring(0, underscoreIdx + 1);
      body = raw.substring(underscoreIdx + 1);
    }

    const carrierObj = CARRIER_PREFIX_OPTIONS.find(opt => opt.prefix === detectedPrefix);

    if (body.includes('-')) {
      const [fromStr, toStr] = body.split('-').map(s => s.trim());
      items.push({
        id: `range_${Date.now()}_${idx}`,
        prefix: detectedPrefix,
        carrier: carrierObj?.carrier || (detectedPrefix ? 'Inny' : 'Wszystkie / Dowolny'),
        type: 'range',
        from: fromStr,
        to: toStr,
        numbers: `${fromStr}-${toStr}`,
        enabled: true
      });
    } else {
      items.push({
        id: `range_${Date.now()}_${idx}`,
        prefix: detectedPrefix,
        carrier: carrierObj?.carrier || (detectedPrefix ? 'Inny' : 'Wszystkie / Dowolny'),
        type: 'list',
        from: body,
        to: body,
        numbers: body,
        enabled: true
      });
    }
  }
  return items;
}

export function expandTrackedItemsToSides(
  arg1?: TrackedRangeItem[] | string,
  arg2?: TrackedRangeItem[] | string
): {
  cleanSides: string[];
  fullItems: { side: string; prefix?: string; raw: string }[];
} {
  let ranges: TrackedRangeItem[] | undefined;
  let inputStr: string | undefined;

  if (Array.isArray(arg1)) {
    ranges = arg1;
    if (typeof arg2 === 'string') inputStr = arg2;
  } else if (typeof arg1 === 'string') {
    inputStr = arg1;
    if (Array.isArray(arg2)) ranges = arg2;
  } else if (Array.isArray(arg2)) {
    ranges = arg2;
  } else if (typeof arg2 === 'string') {
    inputStr = arg2;
  }

  const cleanSidesSet = new Set<string>();
  const fullItems: { side: string; prefix?: string; raw: string }[] = [];

  // 1. If ranges array exists and has elements, prefer ranges
  const effectiveRanges: TrackedRangeItem[] = (Array.isArray(ranges) && ranges.length > 0)
    ? ranges
    : parseStringToRanges(inputStr || '');

  for (const r of effectiveRanges) {
    if (r.enabled === false) continue;
    const pfx = (r.prefix || '').trim();

    if (r.type === 'range' && r.from && r.to) {
      let rawFrom = r.from.trim();
      let rawTo = r.to.trim();
      if (pfx && rawFrom.startsWith(pfx)) rawFrom = rawFrom.substring(pfx.length);
      if (pfx && rawTo.startsWith(pfx)) rawTo = rawTo.substring(pfx.length);

      const sNum = parseInt(rawFrom, 10);
      const eNum = parseInt(rawTo, 10);
      if (!isNaN(sNum) && !isNaN(eNum) && sNum <= eNum && eNum - sNum <= 1000) {
        const padLen = rawFrom.length;
        for (let n = sNum; n <= eNum; n++) {
          const padded = String(n).padStart(padLen > 1 && rawFrom.startsWith('0') ? padLen : 0, '0');
          const finalSide = pfx ? `${pfx}${padded}` : padded;
          cleanSidesSet.add(finalSide);
          fullItems.push({
            side: padded,
            prefix: pfx,
            raw: finalSide
          });
        }
      }
    } else {
      const listStr = r.numbers || r.from || '';
      const parts = listStr.split(',').map(s => s.trim()).filter(Boolean);
      for (const p of parts) {
        let cleanP = p;
        let itemPfx = pfx;
        if (cleanP.includes('_')) {
          const uIdx = cleanP.lastIndexOf('_');
          itemPfx = cleanP.substring(0, uIdx + 1);
          cleanP = cleanP.substring(uIdx + 1);
        } else if (itemPfx && cleanP.startsWith(itemPfx)) {
          cleanP = cleanP.substring(itemPfx.length);
        }
        const finalSide = itemPfx ? `${itemPfx}${cleanP}` : cleanP;
        cleanSidesSet.add(finalSide);
        fullItems.push({
          side: cleanP,
          prefix: itemPfx,
          raw: finalSide
        });
      }
    }
  }

  return {
    cleanSides: Array.from(cleanSidesSet),
    fullItems
  };
}


