import { TransitStop, TransitLine, Vehicle } from '../data/transitData';

/**
 * Utility to parse standard GTFS CSV fields into Albatrosova's transit structures.
 */

export interface GtfsStop {
  stop_id: string;
  stop_code?: string;
  stop_name: string;
  stop_lat: number;
  stop_lon: number;
  location_type?: number;
  parent_station?: string;
}

export interface GtfsRoute {
  route_id: string;
  route_short_name: string;
  route_long_name?: string;
  route_type: number; // 0: Tram, 3: Bus, 2: Rail
  route_color?: string;
}

// Helper to parse CSV rows (handling commas inside double quotes)
export function parseCsvRows(text: string): string[][] {
  const result: string[][] = [];
  const lines = text.split(/\r?\n/);
  
  for (const line of lines) {
    if (!line.trim()) continue;
    const row: string[] = [];
    let insideQuote = false;
    let entry = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        insideQuote = !insideQuote;
      } else if (char === ',' && !insideQuote) {
        row.push(entry.trim());
        entry = '';
      } else {
        entry += char;
      }
    }
    row.push(entry.trim());
    result.push(row);
  }
  return result;
}

/**
 * Parses stops.txt content
 */
export function parseGtfsStops(csvText: string): Record<string, TransitStop> {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return {};
  
  const headers = rows[0].map(h => h.replace(/^"|"$/g, '').toLowerCase().trim());
  
  const stopIdIdx = headers.indexOf('stop_id');
  const stopNameIdx = headers.indexOf('stop_name');
  const stopLatIdx = headers.indexOf('stop_lat');
  const stopLonIdx = headers.indexOf('stop_lon');
  const stopCodeIdx = headers.indexOf('stop_code');
  
  if (stopIdIdx === -1 || stopNameIdx === -1 || stopLatIdx === -1 || stopLonIdx === -1) {
    throw new Error('GTFS stops.txt is missing required headers (stop_id, stop_name, stop_lat, stop_lon)');
  }
  
  const parsedStops: Record<string, TransitStop> = {};
  
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < headers.length) continue;
    
    const id = row[stopIdIdx].replace(/^"|"$/g, '').trim();
    const name = row[stopNameIdx].replace(/^"|"$/g, '').trim();
    const lat = parseFloat(row[stopLatIdx]);
    const lng = parseFloat(row[stopLonIdx]);
    const stopCode = stopCodeIdx !== -1 ? row[stopCodeIdx].replace(/^"|"$/g, '').trim() : undefined;
    
    if (id && name && !isNaN(lat) && !isNaN(lng)) {
      parsedStops[id] = {
        id,
        name,
        lat,
        lng,
        stopCode,
        type: 'bus' // Default type
      };
    }
  }
  
  return parsedStops;
}

/**
 * Parses routes.txt content
 */
export function parseGtfsRoutes(csvText: string): Record<string, TransitLine> {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return {};
  
  const headers = rows[0].map(h => h.replace(/^"|"$/g, '').toLowerCase().trim());
  
  const routeIdIdx = headers.indexOf('route_id');
  const routeShortIdx = headers.indexOf('route_short_name');
  const routeLongIdx = headers.indexOf('route_long_name');
  const routeTypeIdx = headers.indexOf('route_type');
  const routeColorIdx = headers.indexOf('route_color');
  
  if (routeIdIdx === -1 || routeShortIdx === -1) {
    throw new Error('GTFS routes.txt is missing required headers (route_id, route_short_name)');
  }
  
  const parsedLines: Record<string, TransitLine> = {};
  
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < headers.length) continue;
    
    const id = row[routeIdIdx].replace(/^"|"$/g, '').trim();
    const name = row[routeShortIdx].replace(/^"|"$/g, '').trim();
    const longName = routeLongIdx !== -1 ? row[routeLongIdx].replace(/^"|"$/g, '').trim() : '';
    const typeNum = routeTypeIdx !== -1 ? parseInt(row[routeTypeIdx]) : 3;
    const colorHex = routeColorIdx !== -1 ? row[routeColorIdx].replace(/^"|"$/g, '').trim() : '';
    
    const type: 'tram' | 'bus' | 'train' = typeNum === 0 ? 'tram' : typeNum === 2 ? 'train' : 'bus';
    const color = colorHex ? (colorHex.startsWith('#') ? colorHex : `#${colorHex}`) : (type === 'tram' ? '#F7941F' : '#bd202e');
    
    if (id && name) {
      parsedLines[id] = {
        id,
        name,
        type,
        color,
        origin: name,
        destination: longName || name,
        stops: [],
        path: []
      };
    }
  }
  
  return parsedLines;
}
