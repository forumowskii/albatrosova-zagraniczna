export interface ShapeLogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'error';
  source: 'LiveMap' | 'Schedules' | 'App' | 'API';
  lineId?: string;
  message: string;
  details?: any;
}

type DebugListener = (logs: ShapeLogEntry[], enabled: boolean) => void;

let isDebugEnabled = localStorage.getItem('enable_shapes_debug') === 'true';
const logs: ShapeLogEntry[] = [];
const listeners: Set<DebugListener> = new Set();

export const shapeDebug = {
  isEnabled: () => isDebugEnabled,
  setEnabled: (enabled: boolean) => {
    isDebugEnabled = enabled;
    localStorage.setItem('enable_shapes_debug', enabled ? 'true' : 'false');
    notifyListeners();
  },
  log: (type: 'info' | 'success' | 'warning' | 'error', source: 'LiveMap' | 'Schedules' | 'App' | 'API', message: string, lineId?: string, details?: any) => {
    const entry: ShapeLogEntry = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toLocaleTimeString('pl-PL', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }),
      type,
      source,
      lineId,
      message,
      details
    };
    logs.unshift(entry);
    if (logs.length > 200) logs.pop();
    notifyListeners();
  },
  clear: () => {
    logs.length = 0;
    notifyListeners();
  },
  getLogs: () => [...logs],
  subscribe: (listener: DebugListener) => {
    listeners.add(listener);
    listener([...logs], isDebugEnabled);
    return () => {
      listeners.delete(listener);
    };
  }
};

function notifyListeners() {
  const currentLogs = [...logs];
  listeners.forEach(l => l(currentLogs, isDebugEnabled));
}
