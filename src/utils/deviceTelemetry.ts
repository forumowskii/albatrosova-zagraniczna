import { ref, get, set, push } from 'firebase/database';
import { rtdb } from '../firebase';

export interface DeviceTelemetry {
  browser: string;
  os: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  screenResolution: string;
  language: string;
  timeZone: string;
  userAgent: string;
  timestamp: number;
  dateTimeStr: string;
  date: string;
  time: string;
  dayOfWeek: string;
}

export interface InviteCodeStats {
  totalUses: number;
  lastUsedAt?: string;
  lastUsedTimestamp?: number;
  lastDevice?: {
    browser: string;
    os: string;
    deviceType: string;
    screenResolution: string;
    language: string;
    timeZone: string;
  };
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server_device';
  let devId = localStorage.getItem('albatrosova_device_id');
  if (!devId) {
    devId = 'dev_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
    localStorage.setItem('albatrosova_device_id', devId);
  }
  return devId;
}

export function getDeviceTelemetry(): DeviceTelemetry {
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  
  // Browser detection
  let browser = 'Inna przeglądarka';
  if (ua.includes('Firefox/')) {
    const match = ua.match(/Firefox\/([\d.]+)/);
    browser = `Firefox ${match ? match[1] : ''}`.trim();
  } else if (ua.includes('Edg/')) {
    const match = ua.match(/Edg\/([\d.]+)/);
    browser = `Microsoft Edge ${match ? match[1] : ''}`.trim();
  } else if (ua.includes('OPR/') || ua.includes('Opera/')) {
    const match = ua.match(/(?:OPR|Opera)\/([\d.]+)/);
    browser = `Opera ${match ? match[1] : ''}`.trim();
  } else if (ua.includes('Chrome/')) {
    const match = ua.match(/Chrome\/([\d.]+)/);
    browser = `Google Chrome ${match ? match[1] : ''}`.trim();
  } else if (ua.includes('Safari/')) {
    const match = ua.match(/Version\/([\d.]+)/);
    browser = `Safari ${match ? match[1] : ''}`.trim();
  }

  // OS detection
  let os = 'Inny System';
  if (ua.includes('Win')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad') || ua.includes('iPod')) os = 'iOS';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  // Device Type
  let deviceType: 'Mobile' | 'Tablet' | 'Desktop' = 'Desktop';
  if (/iPad|Tablet|(Android(?!.*Mobile))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/Mobile|iPhone|iPod|Android|BlackBerry|IEMobile|Silk/i.test(ua)) {
    deviceType = 'Mobile';
  }

  const screenResolution = typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : 'N/A';
  const language = typeof navigator !== 'undefined' ? (navigator.language || 'pl-PL') : 'pl-PL';
  
  let timeZone = 'Europe/Warsaw';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch (e) {
    // fallback
  }

  const now = new Date();
  const timestamp = now.getTime();

  // Polish days of week
  const daysPl = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  const dayOfWeek = daysPl[now.getDay()];

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const date = `${year}-${month}-${day}`;

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const time = `${hours}:${minutes}:${seconds}`;

  const dateTimeStr = `${day}.${month}.${year}, ${time} (${dayOfWeek})`;

  return {
    browser,
    os,
    deviceType,
    screenResolution,
    language,
    timeZone,
    userAgent: ua,
    timestamp,
    dateTimeStr,
    date,
    time,
    dayOfWeek
  };
}

export async function recordInviteCodeUsage(code: string) {
  if (!code || !code.trim()) return;
  const cleanCode = code.trim();

  try {
    // Check if telemetry logging is disabled by admin
    const disabledRef = ref(rtdb, 'settings/disable_telemetry');
    const disabledSnap = await get(disabledRef);
    if (disabledSnap.exists() && disabledSnap.val() === true) {
      return; // Logging paused
    }

    const telemetry = getDeviceTelemetry();

    // 1. Log entry in invitation_code_logs/{code}
    const logRef = ref(rtdb, `invitation_code_logs/${cleanCode}`);
    await push(logRef, telemetry);

    // 2. Increment total usage counter & update stats in invitation_code_stats/{code}
    const statsRef = ref(rtdb, `invitation_code_stats/${cleanCode}`);
    const snap = await get(statsRef);
    const existing = snap.exists() ? snap.val() : { totalUses: 0 };
    const newCount = (existing.totalUses || 0) + 1;

    await set(statsRef, {
      totalUses: newCount,
      lastUsedAt: telemetry.dateTimeStr,
      lastUsedTimestamp: telemetry.timestamp,
      lastDevice: {
        browser: telemetry.browser,
        os: telemetry.os,
        deviceType: telemetry.deviceType,
        screenResolution: telemetry.screenResolution,
        language: telemetry.language,
        timeZone: telemetry.timeZone
      }
    });
  } catch (err) {
    console.error('Failed to record invite code usage telemetry to Firebase:', err);
  }
}
