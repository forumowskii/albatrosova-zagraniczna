// @ts-nocheck
// Albatrosova Zagraniczna — server (foreign cities only)
// Prague (Golemio, real GPS), Ostrava (MPVnet/ODIS, real GPS),
// Rome (Roma Mobilita GTFS-RT, real GPS), Milano (no GPS feed — real
// waiting times only), Vienna (no GPS feed — real departures only),
// Barcelona (Renfe/FGC GPS + AMB/TMB buses estimated from GTFS-RT
// TripUpdates, no keys; TMB metro/trams have no public realtime feed
// and are not simulated).
// All Polish cities/railways were removed from this copy.
import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import AdmZip from 'adm-zip';
import { execFile } from 'child_process';
import zlib from 'zlib';

// Secrets come from the environment only (see .env.example). Never hardcode.
const GOLEMIO_API_KEY = process.env.GOLEMIO_API_KEY || '';
// Local vault proxy (custom.golemio connector) injects the key; no key in .env needed.
// On a public host set GOLEMIO_API_KEY and talk to Golemio directly.
const GOLEMIO_BASE = process.env.GOLEMIO_BASE_URL || (GOLEMIO_API_KEY ? 'https://api.golemio.cz' : 'http://127.0.0.1:18080');
const GOLEMIO_READY = Boolean(GOLEMIO_API_KEY || process.env.GOLEMIO_BASE_URL);

// Backup/cached vehicle data older than this is never served as live.
const BACKUP_MAX_AGE_MS = 10 * 60 * 1000;

function fileMtimeMs(filePath: string): number {
  try { return fs.statSync(filePath).mtimeMs; } catch (_e) { return 0; }
}

// Static GTFS-derived data ships in data/ (committed, in the deploy ZIP);
// cache/ is a local refresh layer that does not exist on serverless hosts
// (Vercel) — without this fallback stops/routes were empty there.
function staticPath(name: string): string {
  const cached = path.join(process.cwd(), 'cache', name);
  if (fs.existsSync(cached)) return cached;
  return path.join(process.cwd(), 'data', name);
}

// Shared freshness contract for vehicle endpoints:
// { cached, stale, dataAgeMs, dataAgeSeconds, dataTimestamp }
function dataAgeFields(timestamp: number, cached: boolean) {
  const ageMs = timestamp > 0 ? Math.max(0, Date.now() - timestamp) : Number.POSITIVE_INFINITY;
  return {
    cached,
    stale: ageMs > BACKUP_MAX_AGE_MS,
    dataAgeMs: Number.isFinite(ageMs) ? ageMs : null,
    dataAgeSeconds: Number.isFinite(ageMs) ? Math.round(ageMs / 1000) : null,
    dataTimestamp: timestamp > 0 ? new Date(timestamp).toISOString() : null
  };
}

function slugifyIdPart(value: string): string {
  return String(value || 'unknown')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
}

function timingSafeEqualString(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  if (!GOLEMIO_READY) {
    console.warn('[Config] GOLEMIO_API_KEY is not set — Prague vehicles/departures unavailable, static stops/routes still served.');
  }
  if (!process.env.ADMIN_PASSWORD) {
    console.warn('[Config] ADMIN_PASSWORD is not set — POST /api/admin/verify will return 503.');
  }

  // CORS: frontend na GitHub Pages woła API z innego originu.
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,HEAD,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ limit: '1mb', extended: true }));

  // Response shaping for /api JSON (2026-12-25 loading fix):
  // 1) /stops?lat&lng&radiusKm&limit or ?q&limit filters server-side, so
  //    clients never download the full stop list (Prague: 11.7 MB / 19k
  //    stops) just to show the nearest few hundred.
  // 2) /routes?slim=1 drops embedded stops/path/rbls (Vienna: 1.19 MB).
  // 3) gzip for larger JSON bodies (vehicles payloads are ~0.5 MB raw).
  // Requests without these params keep the original payloads unchanged.
  const lastVehiclesRequestAt = new Map<string, number>();
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' && /\/vehicles$/.test(req.path)) {
      lastVehiclesRequestAt.set(req.path, Date.now());
    }
    const originalJson = res.json.bind(res);
    res.json = (body: any) => {
      try {
        if (body && typeof body === 'object' && req.method === 'GET') {
          if (/\/stops$/.test(req.path) && (req.query.q || req.query.lat || req.query.limit)) {
            const all: any[] = Array.isArray(body.list)
              ? body.list
              : Array.isArray(body.stops)
                ? body.stops
                : body.stops && typeof body.stops === 'object'
                  ? Object.values(body.stops)
                  : [];
            const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 400));
            let filtered = all;
            const fold = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const q = fold(String(req.query.q || '').trim());
            if (q.length >= 2) {
              const rank = (name: string) => {
                const n = fold(name);
                return n === q ? 0 : n.startsWith(q) ? 1 : 2;
              };
              filtered = all
                .filter((s: any) => fold(String(s?.name || s?.stopName || '')).includes(q))
                .sort((a: any, b: any) =>
                  rank(String(a?.name || '')) - rank(String(b?.name || '')) ||
                  String(a?.name || '').localeCompare(String(b?.name || '')))
                .slice(0, limit);
            } else if (req.query.lat && req.query.lng) {
              const lat = Number(req.query.lat);
              const lng = Number(req.query.lng);
              const radiusKm = Number(req.query.radiusKm) || 0;
              const cosLat = Math.cos((lat * Math.PI) / 180);
              filtered = all
                .map((s: any) => ({
                  s,
                  d: Math.hypot((Number(s?.lat) - lat) * 111.32, (Number(s?.lng) - lng) * 111.32 * cosLat)
                }))
                .filter((x: any) => Number.isFinite(x.d) && (radiusKm <= 0 || x.d <= radiusKm))
                .sort((a: any, b: any) => a.d - b.d)
                .slice(0, limit)
                .map((x: any) => x.s);
            } else {
              filtered = all.slice(0, limit);
            }
            body = {
              success: true,
              filtered: true,
              total: all.length,
              count: filtered.length,
              ...(body.cityName ? { cityName: body.cityName } : {}),
              ...(body.message ? { message: body.message } : {}),
              stops: filtered
            };
          } else if (/\/routes$/.test(req.path) && req.query.slim && Array.isArray(body.routes)) {
            body = {
              ...body,
              routes: body.routes.map((r: any) => {
                if (!r || typeof r !== 'object') return r;
                const { stops, path, rbls, ...rest } = r;
                return rest;
              })
            };
          }
        }
      } catch (_e) { /* shaping is best-effort; original body still goes out */ }
      const acceptGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
      if (acceptGzip && body && typeof body === 'object' && !res.headersSent) {
        const text = JSON.stringify(body);
        if (text.length > 8192) {
          zlib.gzip(text, { level: 6 }, (err, buf) => {
            if (err || res.headersSent) return originalJson(body);
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            res.removeHeader('Content-Length');
            res.end(buf);
          });
          return res;
        }
      }
      return originalJson(body);
    };
    next();
  });

  // Health check (used by the frontend offline banner)
  app.get('/api/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, ok: true, timestamp: new Date().toISOString() });
  });

  // Admin password verification, server-side only.
  // Contract: POST /api/admin/verify  { "password": "..." }
  //   200 { success:true, ok:true }            — correct
  //   401 { success:false, ok:false }          — wrong
  //   429 { success:false, ok:false, error }   — too many attempts
  //   503 { success:false, ok:false, error }   — ADMIN_PASSWORD not configured
  // Password is compared exactly (case-sensitive) against ADMIN_PASSWORD.
  const adminAttempts = new Map<string, { count: number; windowStart: number }>();
  app.post('/api/admin/verify', (req, res) => {
    const expected = process.env.ADMIN_PASSWORD || '';
    if (!expected) {
      return res.status(503).json({ success: false, ok: false, error: 'Admin password is not configured on the server' });
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const rec = adminAttempts.get(ip);
    if (rec && now - rec.windowStart < 5 * 60 * 1000 && rec.count >= 10) {
      return res.status(429).json({ success: false, ok: false, error: 'Too many attempts, try again later' });
    }
    const provided = typeof req.body?.password === 'string' ? req.body.password : '';
    if (provided && timingSafeEqualString(provided, expected)) {
      adminAttempts.delete(ip);
      return res.json({ success: true, ok: true });
    }
    if (!rec || now - rec.windowStart >= 5 * 60 * 1000) {
      adminAttempts.set(ip, { count: 1, windowStart: now });
    } else {
      rec.count += 1;
    }
    return res.status(401).json({ success: false, ok: false });
  });

  // Image proxy for external vehicle photos (Wikimedia etc.).
  // Only public http(s) URLs; private/loopback targets are rejected (SSRF guard),
  // including after redirects.
  const isPrivateHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
    if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
    const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (m) {
      const [a, b] = [parseInt(m[1], 10), parseInt(m[2], 10)];
      return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
    }
    return false;
  };
  app.get('/api/proxy-image', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) return res.status(400).send('Missing url parameter');
    let target: URL;
    try {
      target = new URL(rawUrl);
    } catch (_e) {
      return res.status(400).send('Invalid url parameter');
    }
    try {
      for (let hop = 0; hop <= 3; hop++) {
        if (!['http:', 'https:'].includes(target.protocol) || isPrivateHost(target.hostname)) {
          return res.status(400).send('URL not allowed');
        }
        const fetchRes = await fetch(target.toString(), {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; Albatrosova/1.0)',
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            ...(target.hostname.includes('wikimedia.org') || target.hostname.includes('wikipedia.org')
              ? { 'Referer': 'https://commons.wikimedia.org/' } : {})
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(10000)
        });
        if ([301, 302, 303, 307, 308].includes(fetchRes.status)) {
          const location = fetchRes.headers.get('location');
          if (!location || hop === 3) break;
          target = new URL(location, target);
          continue;
        }
        if (!fetchRes.ok) {
          return res.redirect(`https://wsrv.nl/?url=${encodeURIComponent(target.toString())}&output=jpg`);
        }
        const contentType = fetchRes.headers.get('content-type') || 'image/jpeg';
        if (!contentType.startsWith('image/')) {
          return res.status(502).send('Upstream did not return an image');
        }
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        return res.send(Buffer.from(await fetchRes.arrayBuffer()));
      }
      return res.status(502).send('Too many redirects');
    } catch (err: any) {
      console.warn('[ProxyImage] Error fetching image, redirecting to CDN fallback:', err?.message);
      return res.redirect(`https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=jpg`);
    }
  });

  // Friendly aliases: /api/prague/* -> /api/golemio/*, /api/milan/* -> /api/milano/*
  app.use((req, res, next) => {
    if (req.url.startsWith('/api/prague/')) req.url = '/api/golemio/' + req.url.slice('/api/prague/'.length);
    else if (req.url.startsWith('/api/milan/')) req.url = '/api/milano/' + req.url.slice('/api/milan/'.length);
    next();
  });

  // Only Prague vehicles need the Golemio key. Without it answer honest
  // JSON (empty vehicle list + noGps) instead of a 500 the frontend
  // silently drops; stops/routes come from bundled static GTFS data
  // (data/prague_*.json) and departures/shape say so honestly.
  app.use('/api/golemio', (req, res, next) => {
    if (!GOLEMIO_READY && req.path === '/vehicles') {
      return res.json({ success: false, gps: false, noGps: true, count: 0, vehicles: [], cityName: 'Praha', message: 'Praga: brak klucza Golemio na serwerze (GOLEMIO_API_KEY) — pojazdy niedostępne, przystanki i linie działają.' });
    }
    next();
  });

  // ==========================================
  // GOLEMIO API - PRAHA (PRAGUE) INTEGRATION
  // ==========================================
  let pragueVehiclesCache: { data: any[]; timestamp: number } = { data: [], timestamp: 0 };
  let pragueStopsCache: { data: Record<string, any>; list: any[]; timestamp: number } = { data: {}, list: [], timestamp: 0 };
  let pragueRoutesCache: { data: any[]; timestamp: number } = { data: [], timestamp: 0 };
  const pragueDeparturesCache = new Map<string, { data: any; timestamp: number }>();

  // Helper function to resolve realistic Prague vehicle models based on registration/side number
  function identifyPragueModel(routeType: number, sideNumStr: string, routeName: string, carrierName: string): string {
    const num = parseInt(sideNumStr, 10);
    const line = String(routeName || '').toUpperCase().trim();
    const carrier = String(carrierName || '').toLowerCase();

    if (routeType === 1 || line === 'A' || line === 'B' || line === 'C') {
      if (line === 'C') return 'Siemens / Škoda M1';
      return 'ČKD / Škoda 81-71M';
    }

    if (routeType === 0) { // Tramvaje
      if (!isNaN(num)) {
        if (num >= 9201 && num <= 9450) return 'Škoda 15T ForCity Alfa';
        if (num >= 9111 && num <= 9170) return 'Škoda 14T Elektra';
        if (num >= 8001 && num <= 8599) return 'Tatra T3R.P / T3R.PLF';
        if (num >= 9051 && num <= 9100) return 'Tatra KT8D5.RN2P';
        if (num >= 7001 && num <= 7299) return 'Tatra T6A5 / T3';
        if (num >= 9001 && num <= 9048) return 'Tatra KT8D5';
        if (num >= 9200 && num <= 9500) return 'Škoda 15T ForCity';
      }
      return 'Škoda 15T / Tatra T3R.P';
    }

    if (routeType === 11 || line === '58' || line === '59') { // Trolejbusy
      if (line === '59') return 'Škoda-Solaris 24m Trollino';
      if (line === '58') return 'Škoda 36Tr / SOR TNS 18';
      return 'Škoda 24Tr / 36Tr Irisbus';
    }

    if (routeType === 2 || line.startsWith('S') || line.startsWith('R') || carrier.includes('dráh') || carrier.includes('čd')) { // Pociągi
      if (line === 'S1' || line === 'S2' || line === 'S4' || line === 'S7' || line === 'S9' || line === 'S22') {
        return 'ČD CityElefant (471)';
      }
      if (line === 'S3' || line === 'S5' || line === 'S6' || line === 'S8') {
        return 'ČD RegioShark / Regionova';
      }
      return 'ČD CityElefant / RegioPanter';
    }

    if (routeType === 3) { // Autobusy
      if (!isNaN(num)) {
        if (num >= 6001 && num <= 6999) return 'SOR NB 18 City';
        if (num >= 3001 && num <= 3999) return 'SOR NB 12 City';
        if (num >= 5001 && num <= 5999) return 'Solaris Urbino 18 / 10.5';
        if (num >= 4001 && num <= 4999) return 'Iveco Urbanway 12M / 18M';
        if (num >= 1001 && num <= 2999) return 'SOR NS 12 / NS 18';
      }
      return 'SOR NB 18 / Solaris Urbino';
    }

    return 'Tabor PID Praha';
  }

  // API Route: Prague Vehicles (Golemio). Stale-while-revalidate like
  // Rome: a Golemio round-trip takes ~1.5 s, so once we have positions
  // the endpoint answers from cache immediately and refreshes in the
  // background (deduped) instead of making every poll wait upstream.
  let pragueVehiclesInFlight: Promise<any[]> | null = null;
  function refreshPragueVehicles(): Promise<any[]> {
    if (pragueVehiclesInFlight) return pragueVehiclesInFlight;
    pragueVehiclesInFlight = (async (): Promise<any[]> => {
      const response = await fetch(`${GOLEMIO_BASE}/v2/vehiclepositions?limit=10000`, {
        headers: { 'x-access-token': GOLEMIO_API_KEY },
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error(`Golemio API error: ${response.status} ${response.statusText}`);

      const json: any = await response.json();
      const features = Array.isArray(json?.features) ? json.features : [];

      const formattedVehicles = features.map((f: any, idx: number) => {
        const p = f.properties || {};
        const pos = p.last_position || {};
        const trip = p.trip || {};
        const gtfs = trip.gtfs || {};
        const coords = f.geometry?.coordinates || [14.4378, 50.0755];
        
        const delaySec = typeof pos.delay?.actual === 'number' ? pos.delay.actual : 0;
        const delayMin = Math.round(delaySec / 60);

        const rawRouteType = gtfs.route_type;
        const routeType = (rawRouteType !== undefined && rawRouteType !== null) ? parseInt(String(rawRouteType), 10) : 3;
        let type: 'tram' | 'bus' | 'skm' | 'trolleybus' | 'metro' = 'bus';
        if (routeType === 0) type = 'tram';
        else if (routeType === 1) type = 'metro';
        else if (routeType === 2) type = 'skm';
        else if (routeType === 11) type = 'trolleybus';

        const lineId = String(gtfs.route_short_name || gtfs.route_id || '').replace(/^L/, '').trim();
        const upperLineId = lineId.toUpperCase();

        // Robust overrides for Prague transit types
        if (['A', 'B', 'C'].includes(upperLineId)) {
          type = 'metro';
        } else if (/^\d+$/.test(lineId) && parseInt(lineId, 10) < 100) {
          type = 'tram';
        }

        const sideNum = trip.vehicle_registration_number ? String(trip.vehicle_registration_number) : '';
        const carrier = trip.agency_name?.scheduled || trip.agency_name?.real || 'Dopravní podnik hl. m. Prahy';
        const model = identifyPragueModel(routeType, sideNum, lineId, carrier);

        let statusState: 'przed_czasem' | 'punktualny' | 'opozniony' | 'przerwa' = 'punktualny';
        if (delayMin >= 3) statusState = 'opozniony';
        else if (delayMin <= -2) statusState = 'przed_czasem';

        const tripOrder = trip.order_in_route;
        const tripParts = String(gtfs.trip_id || '').split('_');
        const extractedBrigade = tripOrder ? String(tripOrder) : (tripParts.length > 1 ? tripParts[1] : (trip.trip_number ? String(trip.trip_number) : ''));

        return {
          id: `PRG_${slugifyIdPart(carrier)}_${sideNum || gtfs.trip_id || idx}`,
          lineId: lineId,
          line: lineId,
          routeId: gtfs.route_id || '',
          tripId: gtfs.trip_id || '',
          type: (type === 'trolleybus') ? 'bus' : type,
          vehicleType: type,
          model: model,
          sideNumber: sideNum || String(gtfs.trip_short_name || '').replace(/[^0-9]/g, ''),
          brigade: extractedBrigade,
          brygada: extractedBrigade,
          speed: typeof pos.speed === 'number' ? Math.round(pos.speed) : 0,
          delayMinutes: delayMin,
          delaySeconds: delaySec,
          direction: gtfs.trip_headsign || 'N/A',
          headsign: gtfs.trip_headsign || 'N/A',
          destination: gtfs.trip_headsign || 'N/A',
          bearing: typeof pos.bearing === 'number' ? pos.bearing : null,
          heading: typeof pos.bearing === 'number' ? pos.bearing : null,
          lat: coords[1],
          lng: coords[0],
          latitude: coords[1],
          longitude: coords[0],
          carrier: carrier,
          operator: carrier,
          statusState: statusState,
          wheelchairRamp: trip.wheelchair_accessible ?? true,
          airConditioning: trip.air_conditioned ?? true,
          hasUsb: trip.usb_chargers ?? false,
          transportBicycles: type === 'skm' || type === 'metro',
          cityName: 'Praha',
          regionId: 'prague',
          companyCode: 'PID',
          organizerCode: 'PID',
          isNoCourse: false,
          isOffline: false,
          pathIndex: 0,
          movingForward: true,
          lastStopName: pos.last_stop?.id || null,
          nextStopName: pos.next_stop?.id || null,
          updatedAt: pos.origin_timestamp || new Date().toISOString()
        };
      }).filter((v: any) => v.lat && v.lng && !isNaN(v.lat) && !isNaN(v.lng));

      const seenPragueIds = new Set<string>();
      for (const v of formattedVehicles) {
        if (seenPragueIds.has(v.id)) v.id = `${v.id}_${v.tripId || seenPragueIds.size}`;
        seenPragueIds.add(v.id);
      }
      pragueVehiclesCache = { data: formattedVehicles, timestamp: Date.now() };
      return formattedVehicles;
    })().finally(() => { pragueVehiclesInFlight = null; });
    return pragueVehiclesInFlight;
  }

  app.get('/api/golemio/vehicles', async (req, res) => {
    const age = Date.now() - pragueVehiclesCache.timestamp;
    if (pragueVehiclesCache.data.length > 0 && age < BACKUP_MAX_AGE_MS) {
      if (age > 4000) void refreshPragueVehicles().catch(() => {});
      return res.json({ success: true, gps: true, noGps: false, ...dataAgeFields(pragueVehiclesCache.timestamp, true), count: pragueVehiclesCache.data.length, vehicles: pragueVehiclesCache.data });
    }
    try {
      const vehicles = await refreshPragueVehicles();
      return res.json({ success: true, gps: true, noGps: false, cached: false, stale: false, dataAgeMs: 0, dataAgeSeconds: 0, count: vehicles.length, vehicles });
    } catch (err: any) {
      console.error('[Golemio] Error fetching Prague vehicles:', err);
      if (pragueVehiclesCache.data.length > 0) {
        return res.json({ success: true, gps: true, noGps: false, ...dataAgeFields(pragueVehiclesCache.timestamp, true), count: pragueVehiclesCache.data.length, vehicles: pragueVehiclesCache.data });
      }
      return res.json({ success: false, gps: false, noGps: true, count: 0, vehicles: [], cityName: 'Praha', message: 'Praga: źródło Golemio niedostępne — ' + err.message });
    }
  });

  // Helper to ensure Prague stops are loaded with pagination.
  // Pages are fetched in parallel and concurrent callers share one load:
  // sequentially paging ~19k stops took ~20 s cold and blocked the first
  // route-shape request behind it.
  let pragueStopsInFlight: Promise<any[]> | null = null;
  async function ensurePragueStops(): Promise<any[]> {
    const now = Date.now();
    if (pragueStopsCache.list.length > 0 && (now - pragueStopsCache.timestamp) < 3600000) {
      return pragueStopsCache.list;
    }
    if (pragueStopsInFlight) return pragueStopsInFlight;
    // Disk copy first: paging 19k stops from Golemio after every server
    // restart eats the API rate limit and starves vehicle positions.
    if (pragueStopsCache.list.length === 0) {
      try {
        const file = staticPath('prague_stops.json');
        const list = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Array.isArray(list) && list.length > 0) {
          const data: Record<string, any> = {};
          for (const st of list) data[st.id] = st;
          pragueStopsCache = { data, list, timestamp: fileMtimeMs(file) };
          if (!GOLEMIO_READY) return list; // bundled static data, no refresh possible
          if (now - pragueStopsCache.timestamp < 3600000) return list;
          pragueStopsInFlight = loadPragueStops(now).finally(() => { pragueStopsInFlight = null; });
          return list; // stale-while-revalidate
        }
      } catch (_e) { /* no disk copy yet */ }
    }
    pragueStopsInFlight = loadPragueStops(now).finally(() => { pragueStopsInFlight = null; });
    return pragueStopsInFlight;
  }

  async function loadPragueStops(now: number): Promise<any[]> {
    try {
      const stopsMap: Record<string, any> = {};
      const stopsList: any[] = [];

      // Batches of 5: firing all 20 pages at once trips Golemio's
      // rate limit (429), which then also blocks vehicle positions.
      const offsets = Array.from({ length: 20 }, (_, i) => i * 1000);
      const pages: any[][] = [];
      for (let i = 0; i < offsets.length; i += 5) {
        pages.push(...await Promise.all(offsets.slice(i, i + 5).map(async (offset) => {
        try {
          const response = await fetch(`${GOLEMIO_BASE}/v2/gtfs/stops?limit=1000&offset=${offset}`, {
            headers: { 'x-access-token': GOLEMIO_API_KEY },
            signal: AbortSignal.timeout(10000)
          });
          if (!response.ok) return [];
          const json: any = await response.json();
          return Array.isArray(json?.features) ? json.features : (Array.isArray(json) ? json : (Array.isArray(json?.stops) ? json.stops : []));
        } catch (_e) {
          return [];
        }
        })));
      }

      for (const rawList of pages) {
        for (const f of rawList) {
          const p = f.properties || f;
          const coords = f.geometry?.coordinates || [p.stop_lon, p.stop_lat] || [0, 0];
          const sId = String(p.stop_id || '');
          const sName = String(p.stop_name || '').trim();
          if (!sId || !sName || !coords[0] || !coords[1]) continue;
          if (stopsMap[sId]) continue;
          const stopObj = {
            id: sId,
            stopId: sId,
            name: sName,
            stopName: sName,
            lat: coords[1],
            lng: coords[0],
            zone: p.zone_id || 'P',
            zoneId: p.zone_id || 'P',
            platformCode: p.platform_code || null,
            wheelchair: p.wheelchair_boarding === 1,
            locationType: p.location_type || 0,
            cityName: 'Praha',
            companyId: 99,
            companyCode: 'PID',
            organizerCode: 'PID',
            passingLines: []
          };
          stopsMap[sId] = stopObj;
          stopsList.push(stopObj);
        }
      }

      if (stopsList.length > 0) {
        pragueStopsCache = { data: stopsMap, list: stopsList, timestamp: now };
        try {
          fs.mkdirSync(path.join(process.cwd(), 'cache'), { recursive: true });
          fs.writeFileSync(path.join(process.cwd(), 'cache', 'prague_stops.json'), JSON.stringify(stopsList));
        } catch (_e) { /* disk copy is best-effort */ }
      }
      return pragueStopsCache.list;
    } catch (e) {
      return pragueStopsCache.list;
    }
  }

  // API Route: Prague Stops (Cached 1h)
  app.get('/api/golemio/stops', async (req, res) => {
    try {
      const list = await ensurePragueStops();
      // List only: map+list doubled payload to ~7.8 MB, stalling phones.
      res.json({ success: true, count: list.length, stops: list });
    } catch (err: any) {
      console.error('[Golemio] Error fetching Prague stops:', err);
      if (pragueStopsCache.list.length > 0) {
        if (!res.headersSent) { return res.json({ success: true, count: pragueStopsCache.list.length, stops: pragueStopsCache.list }); }
      }
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Prague Routes (Cached 1h)
  app.get('/api/golemio/routes', async (req, res) => {
    try {
      const now = Date.now();
      if (pragueRoutesCache.data.length > 0 && (now - pragueRoutesCache.timestamp) < 3600000) {
        return res.json({ success: true, count: pragueRoutesCache.data.length, routes: pragueRoutesCache.data });
      }

      if (!GOLEMIO_READY) {
        try {
          const bundled = JSON.parse(fs.readFileSync(staticPath('prague_routes.json'), 'utf8'));
          if (Array.isArray(bundled) && bundled.length > 0) {
            pragueRoutesCache = { data: bundled, timestamp: now };
            return res.json({ success: true, count: bundled.length, routes: bundled });
          }
        } catch (_e) { /* fall through to honest empty below */ }
        return res.json({ success: true, count: 0, routes: [], message: 'Praga: brak klucza Golemio i brak danych statycznych linii.' });
      }
      const response = await fetch(`${GOLEMIO_BASE}/v2/gtfs/routes`, {
        headers: { 'x-access-token': GOLEMIO_API_KEY }
      });

      if (!response.ok) {
        if (pragueRoutesCache.data.length > 0) {
          return res.json({ success: true, count: pragueRoutesCache.data.length, routes: pragueRoutesCache.data });
        }
        return res.status(response.status).json({ success: false, message: `Golemio routes error: ${response.statusText}` });
      }

      const json: any = await response.json();
      const routesList = Array.isArray(json) ? json : [];

      const formattedRoutes = routesList.map((r: any) => {
        const shortName = String(r.route_short_name || r.route_id || '').replace(/^L/, '');
        const rType = typeof r.route_type === 'number' ? r.route_type : 3;
        
        let category = 'autobus';
        let typeStr = 'bus';
        if (rType === 0) { category = 'tramwaj'; typeStr = 'tram'; }
        else if (rType === 1) { category = 'metro'; typeStr = 'metro'; }
        else if (rType === 2) { category = 'kolej'; typeStr = 'train'; }
        else if (rType === 11) { category = 'trolejbus'; typeStr = 'trolleybus'; }
        else if (rType === 4) { category = 'prom'; typeStr = 'ferry'; }

        let color = r.route_color ? `#${r.route_color}` : '#E11D48';
        if (rType === 1) {
          if (shortName === 'A') color = '#00A562';
          else if (shortName === 'B') color = '#F8B322';
          else if (shortName === 'C') color = '#CF003D';
        } else if (rType === 0) {
          color = '#C41230';
        } else if (rType === 11) {
          color = '#0284C7';
        }

        return {
          id: r.route_id || `PID_${shortName}`,
          routeId: r.route_id,
          name: shortName,
          lineId: shortName,
          title: r.route_long_name || `Linia ${shortName}`,
          category: category,
          type: typeStr,
          color: color,
          textColor: r.route_text_color ? `#${r.route_text_color}` : '#FFFFFF',
          isNight: r.is_night ?? false,
          isRegional: r.is_regional ?? false,
          url: r.route_url || `https://pid.cz/linka/${shortName}`,
          agencyId: r.agency_id || '99'
        };
      });

      pragueRoutesCache = { data: formattedRoutes, timestamp: now };
      res.json({ success: true, count: formattedRoutes.length, routes: formattedRoutes });
    } catch (err: any) {
      console.error('[Golemio] Error fetching Prague routes:', err);
      if (pragueRoutesCache.data.length > 0) {
        if (!res.headersSent) { return res.json({ success: true, count: pragueRoutesCache.data.length, routes: pragueRoutesCache.data }); }
      }
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Prague Departure Board by stop name or stopId
  app.get('/api/golemio/departures', async (req, res) => {
    if (!GOLEMIO_READY) {
      return res.json({ success: true, stops: [], departures: [], infotexts: [], message: 'Praga: odjazdy realtime wymagają klucza Golemio (GOLEMIO_API_KEY) — przystanki i linie działają ze statycznego GTFS.' });
    }
    try {
      const name = req.query.name || req.query.names;
      const ids = req.query.ids || req.query.id || req.query.stopId;
      const limit = req.query.limit || '25';

      let queryParam = '';
      if (ids) queryParam = `ids=${encodeURIComponent(String(ids))}`;
      else if (name) queryParam = `names=${encodeURIComponent(String(name))}`;
      else queryParam = `names=Muzeum`;

      const cacheKey = `${queryParam}_${limit}`;
      const now = Date.now();
      const cached = pragueDeparturesCache.get(cacheKey);
      if (cached && (now - cached.timestamp) < 8000) {
        return res.json(cached.data);
      }

      const response = await fetch(`${GOLEMIO_BASE}/v2/pid/departureboards?${queryParam}&limit=${limit}`, {
        headers: { 'x-access-token': GOLEMIO_API_KEY }
      });

      if (!response.ok) {
        return res.status(response.status).json({ success: false, message: `Golemio departureboards error: ${response.statusText}` });
      }

      const data: any = await response.json();
      const departures = (Array.isArray(data?.departures) ? data.departures : []).map((d: any) => {
        const rName = d.route?.short_name || '';
        const headsign = d.trip?.headsign || '';
        const delaySec = d.delay?.seconds || 0;
        const delayMin = Math.round(delaySec / 60);

        return {
          line: rName,
          headsign: headsign,
          destination: headsign,
          direction: headsign,
          routeType: d.route?.type,
          platform: d.stop?.platform_code || null,
          stopName: d.last_stop?.name || d.stop?.id,
          scheduledTime: d.departure_timestamp?.scheduled ? d.departure_timestamp.scheduled.slice(11, 16) : null,
          predictedTime: d.departure_timestamp?.predicted ? d.departure_timestamp.predicted.slice(11, 16) : null,
          delayMinutes: delayMin,
          delaySeconds: delaySec,
          minutesUntil: d.departure_timestamp?.minutes || '0',
          isWheelchair: d.trip?.is_wheelchair_accessible ?? false,
          isAirConditioned: d.trip?.is_air_conditioned ?? false,
          isCanceled: d.trip?.is_canceled ?? false,
          tripId: d.trip?.id
        };
      });

      const result = {
        success: true,
        stops: data?.stops || [],
        departures: departures,
        infotexts: data?.infotexts || []
      };

      pragueDeparturesCache.set(cacheKey, { data: result, timestamp: now });
      res.json(result);
    } catch (err: any) {
      console.error('[Golemio] Error fetching Prague departures:', err);
      if (!res.headersSent) { res.status(500).json({ success: false, error: err.message }); }
    }
  });

  const pragueShapesCache = new Map<string, { data: any; timestamp: number }>();

  // API Route: Prague Route Shape & Details
  app.get('/api/golemio/route-shape', async (req, res) => {
    try {
      const lineId = String(req.query.lineId || req.query.line || '').replace(/^PID_/i, '').replace(/^L/, '').trim();
      const tripId = String(req.query.tripId || '').trim();
      const direction = String(req.query.direction || '').trim();

      if (!lineId && !tripId) {
        return res.status(400).json({ success: false, message: 'Wymagany parametr lineId lub tripId' });
      }

      const cacheKey = `${lineId}_${tripId}_${direction}`;
      const now = Date.now();
      const cached = pragueShapesCache.get(cacheKey);
      if (cached && (now - cached.timestamp) < 3600000 && cached.data?.path?.length > 2) {
        return res.json(cached.data);
      }

      // Metro preset paths and stations for Prague A, B, C
      const METRO_PATHS: Record<string, [number, number][]> = {
        'A': [
          [50.0754, 14.3414], [50.0863, 14.3601], [50.0963, 14.3606], [50.0998, 14.3732],
          [50.1005, 14.3934], [50.0964, 14.4048], [50.0903, 14.4093], [50.0881, 14.4173],
          [50.0833, 14.4239], [50.0792, 14.4307], [50.0753, 14.4373], [50.0778, 14.4509],
          [50.0776, 14.4616], [50.0782, 14.4746], [50.0743, 14.4913], [50.0683, 14.5085],
          [50.0763, 14.5159]
        ],
        'B': [
          [50.0401, 14.2907], [50.0471, 14.3061], [50.0458, 14.3216], [50.0455, 14.3328],
          [50.0504, 14.3429], [50.0514, 14.3524], [50.0543, 14.3701], [50.0577, 14.3888],
          [50.0628, 14.4087], [50.0713, 14.4042], [50.0754, 14.4180], [50.0818, 14.4190],
          [50.0843, 14.4235], [50.0883, 14.4305], [50.0903, 14.4384], [50.0926, 14.4526],
          [50.0965, 14.4646], [50.1009, 14.4751], [50.1077, 14.4925], [50.1114, 14.5029],
          [50.1107, 14.5157], [50.1066, 14.5376], [50.1064, 14.5574], [50.1084, 14.5779]
        ],
        'C': [
          [50.1264, 14.5156], [50.1192, 14.4996], [50.1246, 14.4891], [50.1272, 14.4695],
          [50.1232, 14.4539], [50.1097, 14.4402], [50.0997, 14.4397], [50.0903, 14.4384],
          [50.0833, 14.4353], [50.0792, 14.4307], [50.0754, 14.4301], [50.0628, 14.4306],
          [50.0561, 14.4389], [50.0504, 14.4402], [50.0444, 14.4447], [50.0322, 14.4599],
          [50.0381, 14.4764], [50.0315, 14.4912], [50.0287, 14.5135], [50.0309, 14.5359]
        ]
      };

      const METRO_STATION_NAMES: Record<string, string[]> = {
        'A': ['Nemocnice Motol', 'Petřiny', 'Nádraží Veleslavín', 'Bořislavka', 'Dejvická', 'Hradčanská', 'Malostranská', 'Staroměstská', 'Můstek', 'Muzeum', 'Náměstí Míru', 'Jiřího z Poděbrad', 'Flora', 'Želivského', 'Strašnická', 'Skalka', 'Depo Hostivař'],
        'B': ['Zličín', 'Stodůlky', 'Luka', 'Lužiny', 'Hůrka', 'Nové Butovice', 'Jinonice', 'Radlická', 'Smíchovské nádraží', 'Anděl', 'Karlovo náměstí', 'Národní třída', 'Můstek', 'Náměstí Republiky', 'Florenc', 'Křižíkova', 'Invalidovna', 'Palmovka', 'Českomoravská', 'Vysočanská', 'Kolbenova', 'Hloubětín', 'Rajská zahrada', 'Černý Most'],
        'C': ['Letňany', 'Prosek', 'Střížkov', 'Ládví', 'Kobylisy', 'Nádraží Holešovice', 'Vltavská', 'Florenc', 'Hlavní nádraží', 'Muzeum', 'I. P. Pavlova', 'Vyšehrad', 'Pražského povstání', 'Pankrác', 'Budějovická', 'Kačerov', 'Roztyly', 'Chodov', 'Opatov', 'Háje']
      };

      const upperLine = lineId.toUpperCase();
      if (METRO_PATHS[upperLine]) {
        const mPath = METRO_PATHS[upperLine];
        const mNames = METRO_STATION_NAMES[upperLine] || [];
        const mStops = mPath.map((p, idx) => ({
          id: `PRG_METRO_${upperLine}_${idx + 1}`,
          stopId: `PRG_METRO_${upperLine}_${idx + 1}`,
          name: mNames[idx] || `Stacja ${idx + 1}`,
          stopName: mNames[idx] || `Stacja ${idx + 1}`,
          lat: p[0],
          lng: p[1],
          zone: 'P',
          zoneId: 'P',
          cityName: 'Praha',
          companyCode: 'PID',
          platformCode: '1'
        }));

        const result = {
          success: true,
          lineId: upperLine,
          shapeId: `METRO_${upperLine}`,
          pointCount: mPath.length,
          path: mPath,
          stops: mStops
        };
        pragueShapesCache.set(cacheKey, { data: result, timestamp: now });
        return res.json(result);
      }

      if (!GOLEMIO_READY) {
        return res.status(404).json({ success: false, message: 'Praga: trasa linii wymaga klucza Golemio (GOLEMIO_API_KEY); metro A/B/C działa bez klucza.' });
      }
      // Fast path: a known trip (clicked vehicle, or a live vehicle of
      // this line/direction from the vehicles cache) resolves in ONE
      // Golemio call carrying both the shape and the ordered stops.
      // The old flow chained trip -> shape -> geometric matching of
      // ~19k stops, which is what made route loading feel slow.
      let fastTrip = tripId;
      if (!fastTrip && lineId) {
        const matched = (pragueVehiclesCache.data || []).filter((v: any) => {
          const l = String(v.lineId || '').replace(/^PID_/i, '').replace(/^L/, '').toUpperCase();
          return l === lineId.toUpperCase() && v.tripId;
        });
        const dirMatch = direction
          ? matched.find((v: any) => String(v.direction || '').toLowerCase() === direction.toLowerCase())
          : undefined;
        fastTrip = (dirMatch || matched[0])?.tripId || '';
      }
      if (!fastTrip && lineId) {
        try {
          const vRes = await fetch(`${GOLEMIO_BASE}/v2/vehiclepositions?routeShortName=${encodeURIComponent(lineId)}`, {
            headers: { 'x-access-token': GOLEMIO_API_KEY },
            signal: AbortSignal.timeout(3500)
          });
          if (vRes.ok) {
            const vJson: any = await vRes.json();
            const features = (Array.isArray(vJson?.features) ? vJson.features : [])
              .filter((f: any) => f.properties?.trip?.gtfs?.trip_id);
            const dirMatch = direction
              ? features.find((f: any) => String(f.properties?.trip?.gtfs?.trip_headsign || '').toLowerCase() === direction.toLowerCase())
              : undefined;
            fastTrip = (dirMatch || features[0])?.properties?.trip?.gtfs?.trip_id || '';
          }
        } catch (_e) { /* legacy flow below */ }
      }
      if (fastTrip) {
        try {
          const tripRes = await fetch(
            `${GOLEMIO_BASE}/v2/gtfs/trips/${encodeURIComponent(fastTrip)}?includeStops=true&includeShapes=true`,
            { headers: { 'x-access-token': GOLEMIO_API_KEY }, signal: AbortSignal.timeout(6000) }
          );
          if (tripRes.ok) {
            const tripData: any = await tripRes.json();
            const shapeFeatures = Array.isArray(tripData?.shapes) ? tripData.shapes : [];
            const fastPath = shapeFeatures
              .slice()
              .sort((a: any, b: any) => (a.properties?.shape_pt_sequence || 0) - (b.properties?.shape_pt_sequence || 0))
              .filter((f: any) => f.geometry?.coordinates?.length >= 2)
              .map((f: any) => [f.geometry.coordinates[1], f.geometry.coordinates[0]] as [number, number]);
            const fastStops = (Array.isArray(tripData?.stops) ? tripData.stops : [])
              .filter((f: any) => f.geometry?.coordinates?.length >= 2 && f.properties?.stop_name)
              .map((f: any) => ({
                id: String(f.properties.stop_id || ''),
                stopId: String(f.properties.stop_id || ''),
                name: String(f.properties.stop_name),
                stopName: String(f.properties.stop_name),
                lat: f.geometry.coordinates[1],
                lng: f.geometry.coordinates[0],
                zone: f.properties.zone_id || 'P',
                zoneId: f.properties.zone_id || 'P',
                platformCode: f.properties.platform_code || null,
                cityName: 'Praha',
                companyCode: 'PID'
              }));
            if (fastPath.length >= 2) {
              const result = {
                success: true,
                lineId: lineId || String(tripData.route_id || '').replace(/^L/, ''),
                shapeId: tripData.shape_id || `PID_${lineId}`,
                pointCount: fastPath.length,
                path: fastPath,
                stops: fastStops,
                headsign: tripData.trip_headsign || direction
              };
              pragueShapesCache.set(cacheKey, { data: result, timestamp: now });
              return res.json(result);
            }
          }
        } catch (_e) { /* fall through to the legacy flow below */ }
      }

      // Ensure Prague stops cache is populated (legacy fallback only)
      const stopsList = await ensurePragueStops();

      let targetTrip = tripId;
      let resolvedShapeId = '';
      let tripHeadsign = direction;

      // 1. If tripId is provided, fetch trip data directly to get shape_id & trip_headsign
      if (targetTrip) {
        try {
          const tripRes = await fetch(`${GOLEMIO_BASE}/v2/gtfs/trips/${encodeURIComponent(targetTrip)}`, {
            headers: { 'x-access-token': GOLEMIO_API_KEY },
            signal: AbortSignal.timeout(3000)
          });
          if (tripRes.ok) {
            const tripData: any = await tripRes.json();
            if (tripData?.shape_id) {
              resolvedShapeId = tripData.shape_id;
            }
            if (tripData?.trip_headsign) {
              tripHeadsign = tripData.trip_headsign;
            }
          }
        } catch (e) {}
      }

      // 2. If no shape_id yet, find active vehicle matching line and direction
      if (!resolvedShapeId && lineId) {
        try {
          // Check memory cache first
          let matchedVehs: any[] = (pragueVehiclesCache.data || []).filter((v: any) => {
            const l = String(v.lineId || '').replace(/^PID_/i, '').replace(/^L/, '').toUpperCase();
            return l === lineId.toUpperCase() && v.tripId;
          });

          // If not in cache, query Golemio vehiclepositions with targeted line filter
          if (matchedVehs.length === 0) {
            const vRes = await fetch(`${GOLEMIO_BASE}/v2/vehiclepositions?routeShortName=${encodeURIComponent(lineId)}`, {
              headers: { 'x-access-token': GOLEMIO_API_KEY },
              signal: AbortSignal.timeout(3500)
            });
            if (vRes.ok) {
              const vJson: any = await vRes.json();
              if (Array.isArray(vJson?.features)) {
                matchedVehs = vJson.features
                  .filter((f: any) => f.properties?.trip?.gtfs?.trip_id)
                  .map((f: any) => ({
                    lineId: f.properties?.trip?.gtfs?.route_short_name || f.properties?.trip?.gtfs?.route_id || lineId,
                    tripId: f.properties?.trip?.gtfs?.trip_id || '',
                    direction: f.properties?.trip?.gtfs?.trip_headsign || '',
                    lat: f.geometry?.coordinates?.[1] || 0,
                    lng: f.geometry?.coordinates?.[0] || 0
                  }));
              }
            }
          }

          // Also try with routeId=L{lineId} if still not found
          if (matchedVehs.length === 0) {
            const vRes2 = await fetch(`${GOLEMIO_BASE}/v2/vehiclepositions?routeId=L${encodeURIComponent(lineId)}`, {
              headers: { 'x-access-token': GOLEMIO_API_KEY },
              signal: AbortSignal.timeout(3000)
            });
            if (vRes2.ok) {
              const vJson2: any = await vRes2.json();
              if (Array.isArray(vJson2?.features)) {
                matchedVehs = vJson2.features
                  .filter((f: any) => f.properties?.trip?.gtfs?.trip_id)
                  .map((f: any) => ({
                    lineId: f.properties?.trip?.gtfs?.route_short_name || f.properties?.trip?.gtfs?.route_id || lineId,
                    tripId: f.properties?.trip?.gtfs?.trip_id || '',
                    direction: f.properties?.trip?.gtfs?.trip_headsign || '',
                    lat: f.geometry?.coordinates?.[1] || 0,
                    lng: f.geometry?.coordinates?.[0] || 0
                  }));
              }
            }
          }

          if (matchedVehs.length > 0) {
            let bestVeh = matchedVehs[0];
            if (direction) {
              const dirMatch = matchedVehs.find((v: any) => {
                const h = String(v.direction || '').toLowerCase();
                return h.includes(direction.toLowerCase()) || direction.toLowerCase().includes(h);
              });
              if (dirMatch) bestVeh = dirMatch;
            }

            targetTrip = bestVeh.tripId;
            if (bestVeh.direction) tripHeadsign = bestVeh.direction;

            const tRes = await fetch(`${GOLEMIO_BASE}/v2/gtfs/trips/${encodeURIComponent(targetTrip)}`, {
              headers: { 'x-access-token': GOLEMIO_API_KEY },
              signal: AbortSignal.timeout(3000)
            });
            if (tRes.ok) {
              const tData: any = await tRes.json();
              if (tData?.shape_id) {
                resolvedShapeId = tData.shape_id;
              }
              if (tData?.trip_headsign) {
                tripHeadsign = tData.trip_headsign;
              }
            }
          }
        } catch (e) {}
      }

      // (No trips-by-route fallback: Golemio removed the routeId filter
      // from /v2/gtfs/trips, so a line with no live vehicle has no trip
      // to resolve a shape from and returns empty immediately.)

      // 4. Fetch the detailed shape geometry
      let finalPath: [number, number][] = [];
      if (resolvedShapeId) {
        try {
          const shapeRes = await fetch(`${GOLEMIO_BASE}/v2/gtfs/shapes/${encodeURIComponent(resolvedShapeId)}`, {
            headers: { 'x-access-token': GOLEMIO_API_KEY },
            signal: AbortSignal.timeout(4000)
          });
          if (shapeRes.ok) {
            const shapeData: any = await shapeRes.json();
            const features = Array.isArray(shapeData?.features) ? shapeData.features : [];
            if (features.length >= 2) {
              const sorted = features.slice().sort((a: any, b: any) => 
                (a.properties?.shape_pt_sequence || 0) - (b.properties?.shape_pt_sequence || 0)
              );
              finalPath = sorted
                .filter((f: any) => f.geometry?.coordinates && f.geometry.coordinates.length >= 2)
                .map((f: any) => [f.geometry.coordinates[1], f.geometry.coordinates[0]] as [number, number]);
            }
          }
        } catch (e) {}
      }

      // 5. If shape fetch succeeded, match ordered route stops accurately along the trajectory
      let routeStops: any[] = [];
      if (finalPath.length >= 2 && stopsList.length > 0) {
        let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        for (const [pLat, pLng] of finalPath) {
          if (pLat < minLat) minLat = pLat;
          if (pLat > maxLat) maxLat = pLat;
          if (pLng < minLng) minLng = pLng;
          if (pLng > maxLng) maxLng = pLng;
        }
        const bMinLat = minLat - 0.005;
        const bMaxLat = maxLat + 0.005;
        const bMinLng = minLng - 0.005;
        const bMaxLng = maxLng + 0.005;

        const distToSegment = (lat: number, lng: number, lat1: number, lng1: number, lat2: number, lng2: number) => {
          const dx = lng2 - lng1;
          const dy = lat2 - lat1;
          const lenSq = dx * dx + dy * dy;
          if (lenSq === 0) {
            const dLat = lat - lat1;
            const dLng = lng - lng1;
            return { dist: Math.sqrt(dLat * dLat + dLng * dLng), t: 0 };
          }
          let t = ((lng - lng1) * dx + (lat - lat1) * dy) / lenSq;
          t = Math.max(0, Math.min(1, t));
          const projLat = lat1 + t * dy;
          const projLng = lng1 + t * dx;
          const dLat = lat - projLat;
          const dLng = lng - projLng;
          return { dist: Math.sqrt(dLat * dLat + dLng * dLng), t };
        };

        const candidateStops: any[] = [];
        for (const s of stopsList) {
          if (!s.name || !s.lat || !s.lng) continue;
          if (s.lat < bMinLat || s.lat > bMaxLat || s.lng < bMinLng || s.lng > bMaxLng) continue;
          // Filter out internal technical/non-passenger entries
          if (/^(E\d+|Kolej|\(|hr\.VUSC|Vstup|Pha hl\.n|Výstup|Zácvik)/i.test(s.name) || s.locationType === 2 || s.locationType === 3) {
            continue;
          }
          let minD = Infinity;
          let minIdx = -1;
          for (let i = 0; i < finalPath.length - 1; i++) {
            const { dist, t } = distToSegment(s.lat, s.lng, finalPath[i][0], finalPath[i][1], finalPath[i+1][0], finalPath[i+1][1]);
            if (dist < minD) {
              minD = dist;
              minIdx = i + t;
            }
          }
          // Allow slightly higher tolerance near route start/end so loop platforms are never omitted
          const isNearEnd = minIdx < 15 || minIdx > finalPath.length - 20;
          const maxDist = isNearEnd ? 0.0020 : 0.0010;
          if (minD < maxDist) {
            candidateStops.push({ ...s, pathIdx: minIdx, minD });
          }
        }

        candidateStops.sort((a, b) => a.pathIdx - b.pathIdx);

        // Group / deduplicate adjacent stops with same clean name
        for (const c of candidateStops) {
          const cleanName = c.name.replace(/\s*\(\w+\)$/, '').trim();
          const last = routeStops[routeStops.length - 1];
          if (!last || last.name.toLowerCase() !== cleanName.toLowerCase()) {
            routeStops.push({
              id: c.id,
              stopId: c.id,
              name: cleanName,
              stopName: cleanName,
              lat: c.lat,
              lng: c.lng,
              zone: c.zone || 'P',
              zoneId: c.zone || 'P',
              platformCode: c.platformCode || null,
              cityName: 'Praha',
              companyCode: 'PID'
            });
          }
        }

        // Ensure the terminus stop matching trip_headsign is included as the final stop
        if (tripHeadsign && routeStops.length > 0) {
          const cleanHead = tripHeadsign.trim().toLowerCase();
          const lastStop = routeStops[routeStops.length - 1];
          if (lastStop && !lastStop.name.toLowerCase().includes(cleanHead) && !cleanHead.includes(lastStop.name.toLowerCase())) {
            const endPathPoint = finalPath[finalPath.length - 1];
            const matchingEndStop = stopsList.find((s: any) => {
              if (!s.name || !s.lat || !s.lng) return false;
              if (/^(E\d+|Kolej|\(|hr\.VUSC|Vstup|Pha hl\.n|Výstup)/i.test(s.name)) return false;
              if (!s.name.toLowerCase().includes(cleanHead) && !cleanHead.includes(s.name.toLowerCase())) return false;
              const d = Math.hypot(s.lat - endPathPoint[0], s.lng - endPathPoint[1]);
              return d < 0.005; // within ~500m of end of track
            });
            if (matchingEndStop) {
              const cleanEndName = matchingEndStop.name.replace(/\s*\(\w+\)$/, '').trim();
              routeStops.push({
                id: matchingEndStop.id,
                stopId: matchingEndStop.id,
                name: cleanEndName,
                stopName: cleanEndName,
                lat: matchingEndStop.lat,
                lng: matchingEndStop.lng,
                zone: matchingEndStop.zone || 'P',
                zoneId: matchingEndStop.zone || 'P',
                platformCode: matchingEndStop.platformCode || null,
                cityName: 'Praha',
                companyCode: 'PID'
              });
            }
          }
        }
      }

      const responseObj = {
        success: finalPath.length >= 2,
        lineId: lineId,
        shapeId: resolvedShapeId || `PID_${lineId}`,
        pointCount: finalPath.length,
        path: finalPath,
        stops: routeStops,
        headsign: tripHeadsign
      };

      if (finalPath.length >= 2) {
        pragueShapesCache.set(cacheKey, { data: responseObj, timestamp: now });
      }

      res.json(responseObj);
    } catch (err: any) {
      console.error('[Golemio] Error fetching route shape:', err);
      if (!res.headersSent) { res.status(500).json({ success: false, error: err.message }); }
    }
  });

  // ==========================================
  // ROME (ROMA MOBILITÀ / ATAC) TRANSIT ENGINE
  // ==========================================
  let romeVehiclesCache: { data: any[]; timestamp: number } = { data: [], timestamp: 0 };
  let romeStopsCache: { list: any[]; map: Record<string, any>; timestamp: number } = { list: [], map: {}, timestamp: 0 };
  let romeRoutesCache: { data: any[]; timestamp: number } = { data: [], timestamp: 0 };
  let romeAlertsCache: { data: any[]; timestamp: number } = { data: [], timestamp: 0 };
  let romeTripUpdatesCache: { map: Record<string, any>; timestamp: number } = { map: {}, timestamp: 0 };
  let romeShapesByRoute: Record<string, any> = {};
  let romeTripsMap: Record<string, any> = {};
  const romeShapesCache = new Map<string, { data: any; timestamp: number }>();

  let romeShapesLoadAttempted = false;
  let romeShapesSource: 'json-cache' | 'gtfs-partial' | 'none' = 'none';

  // The prebuilt JSON caches (rome_shapes_by_route.json / rome_trips_map.json)
  // were truncated at ~2 MB and no longer parse; they were removed from cache/.
  // Fallback: rebuild route shapes from the partial GTFS text files in
  // cache/rome_gtfs/ (shapes.txt / trips.txt are also truncated, so coverage
  // is partial — routes without a complete shape simply 404 as before).
  // Drop fresh, complete JSON caches back into cache/ to restore full coverage.
  function buildRomeShapesFromPartialGtfs(): void {
    const gtfsDir = path.join(process.cwd(), 'cache', 'rome_gtfs');
    const shapesTxt = path.join(gtfsDir, 'shapes.txt');
    const tripsTxt = path.join(gtfsDir, 'trips.txt');
    if (!fs.existsSync(shapesTxt) || !fs.existsSync(tripsTxt)) return;

    const shapePoints = new Map<string, { seq: number; lat: number; lng: number }[]>();
    for (const line of fs.readFileSync(shapesTxt, 'utf8').split('\n').slice(1)) {
      const parts = line.split(',');
      if (parts.length < 4) continue; // truncated last line
      const lat = parseFloat(parts[1]); const lng = parseFloat(parts[2]); const seq = parseInt(parts[3], 10);
      if (!parts[0] || isNaN(lat) || isNaN(lng) || isNaN(seq)) continue;
      if (!shapePoints.has(parts[0])) shapePoints.set(parts[0], []);
      shapePoints.get(parts[0])!.push({ seq, lat, lng });
    }
    const shapePaths = new Map<string, [number, number][]>();
    for (const [shapeId, pts] of shapePoints) {
      if (pts.length >= 2) shapePaths.set(shapeId, pts.sort((a, b) => a.seq - b.seq).map(pt => [pt.lat, pt.lng] as [number, number]));
    }

    // Minimal CSV field splitter (trip_headsign may be quoted and contain commas)
    const splitCsv = (line: string): string[] => {
      const out: string[] = []; let cur = ''; let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
        else if (ch === ',' && !inQuotes) { out.push(cur); cur = ''; }
        else cur += ch;
      }
      out.push(cur);
      return out;
    };

    const byRoute: Record<string, any> = {};
    const trips: Record<string, any> = {};
    for (const line of fs.readFileSync(tripsTxt, 'utf8').split('\n').slice(1)) {
      const f = splitCsv(line.trim());
      if (f.length < 8) continue; // truncated last line
      const [routeId, , tripId, headsign, , directionId, , shapeId] = f;
      if (!routeId || !tripId) continue;
      trips[tripId] = { routeId, dirId: directionId || '0', headsign: headsign || '', shapeId };
      const shapePath = shapePaths.get(shapeId);
      if (!shapePath) continue;
      if (!byRoute[routeId]) byRoute[routeId] = { direction0: null, direction1: null, path: shapePath, stops: [], longName: headsign || routeId, partial: true };
      const dirKey = directionId === '1' ? 'direction1' : 'direction0';
      if (!byRoute[routeId][dirKey]) {
        byRoute[routeId][dirKey] = { path: shapePath, stops: [], headsign: headsign || routeId };
      }
    }
    if (Object.keys(byRoute).length > 0) {
      romeShapesByRoute = byRoute;
      romeTripsMap = trips;
      romeShapesSource = 'gtfs-partial';
      console.warn(`[Rome] Shapes rebuilt from partial GTFS text cache: ${Object.keys(byRoute).length} routes (incomplete coverage).`);
    }
  }

  function ensureRomeShapesData(): Record<string, any> {
    if (Object.keys(romeShapesByRoute).length > 0 || romeShapesLoadAttempted) return romeShapesByRoute;
    romeShapesLoadAttempted = true;
    const shapesFile = staticPath('rome_shapes_by_route.json');
    const tripsFile = path.join(process.cwd(), 'cache', 'rome_trips_map.json');
    try {
      if (fs.existsSync(shapesFile)) {
        romeShapesByRoute = JSON.parse(fs.readFileSync(shapesFile, 'utf8'));
      }
      if (fs.existsSync(tripsFile)) {
        romeTripsMap = JSON.parse(fs.readFileSync(tripsFile, 'utf8'));
      }
      if (Object.keys(romeShapesByRoute).length > 0) {
        romeShapesSource = 'json-cache';
        return romeShapesByRoute;
      }
    } catch (e: any) {
      console.warn('[Rome] Prebuilt shapes cache is damaged/truncated, falling back to partial GTFS:', e?.message);
      romeShapesByRoute = {};
      romeTripsMap = {};
    }
    try { buildRomeShapesFromPartialGtfs(); } catch (e: any) {
      console.warn('[Rome] Partial GTFS shapes fallback failed:', e?.message);
    }
    return romeShapesByRoute;
  }

  let romeVehiclesSource: 'live' | 'backup' = 'backup';
  // Data timestamp of a Rome backup = newest vehicle updatedAt (file mtime as fallback),
  // NOT the moment we happened to read the file.
  function romeBackupTimestamp(vehicles: any[], filePath: string): number {
    let newest = 0;
    for (const v of vehicles) {
      const t = Date.parse(v?.updatedAt || '');
      if (!isNaN(t) && t > newest) newest = t;
    }
    return newest || fileMtimeMs(filePath);
  }

  // Prime Rome vehicles cache immediately on startup from disk backup if available.
  // The backup keeps its real data age; /api/rome/vehicles refuses to serve it
  // as live once it is older than BACKUP_MAX_AGE_MS.
  try {
    const backupFile = path.join(process.cwd(), 'cache', 'rome_vehicles_backup.json');
    if (fs.existsSync(backupFile)) {
      const backupData = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
      if (Array.isArray(backupData) && backupData.length > 0) {
        romeVehiclesCache = { data: backupData, timestamp: romeBackupTimestamp(backupData, backupFile) };
        romeVehiclesSource = 'backup';
      }
    }
  } catch (_e) {}

  function identifyRomeModel(routeId: string, sideNum: string, type: string): string {
    const cleanLine = String(routeId || '').toUpperCase().trim();
    const num = parseInt(String(sideNum || '').replace(/\D/g, ''), 10) || 0;

    if (type === 'metro' || ['MA', 'MB', 'MB1', 'MC', 'A', 'B', 'C'].includes(cleanLine)) {
      if (cleanLine === 'MC' || cleanLine === 'C') return 'Hitachi Driverless Linea C';
      return 'CAF S/300 (MA300/MB400)';
    }
    if (type === 'tram' || ['2', '3', '5', '8', '14', '19'].includes(cleanLine) || (num >= 7000 && num <= 7120) || (num >= 9101 && num <= 9255)) {
      if (num >= 9101 && num <= 9128) return 'Fiat Cityway I (9100)';
      if (num >= 9201 && num <= 9255 || cleanLine === '8' || cleanLine === '3') return 'Fiat Cityway II (9200)';
      return 'Stanga Serie 7000 / TAS';
    }
    if (cleanLine === '74' || (num >= 8601 && num <= 8650)) {
      return 'Solaris Trollino 18 Kiepe';
    }
    if (num >= 8501 && num <= 8550) {
      return 'BredaMenarinibus Avancity+ HTB 18';
    }
    if ((num >= 101 && num <= 300) || (num >= 701 && num <= 918) || (num >= 6000 && num <= 6183)) {
      return 'Mercedes-Benz Citaro C2 Hybrid';
    }
    if (num >= 551 && num <= 590) {
      return 'Iveco Bus Urbanway 18';
    }
    if (num >= 400 && num <= 550) {
      return 'Irisbus Citelis 18 EEV';
    }
    if (num >= 1301 && num <= 1320) {
      return 'Menarinibus Citymood 10.5 Diesel';
    }
    if (num >= 1721 && num <= 1799) {
      return 'CAM Autodromo Alè';
    }
    if ((num >= 2301 && num <= 2325) || (num >= 2401 && num <= 2577)) {
      return 'Menarinibus Citymood 12 CNG';
    }
    if ((num >= 2101 && num <= 2241) || (num >= 2601 && num <= 2937)) {
      return 'Menarinibus Citymood 12 Diesel';
    }
    if (num >= 3001 && num <= 3200) {
      return 'Irisbus Citelis 12 EEV';
    }
    if ((num >= 3301 && num <= 3430) || (num >= 3471 && num <= 3485) || (num >= 3501 && num <= 3599) || (num >= 7400 && num <= 7999)) {
      return 'Iveco Bus Urbanway 12';
    }
    if (num >= 4501 && num <= 4550) {
      return 'Indcar Mobi (Iveco Daily 70C)';
    }
    if (num >= 9801 && num <= 9999) {
      return 'Solaris Urbino 12';
    }
    if (num >= 9501 && num <= 9800) {
      return 'Iveco Bus Crossway LE 12';
    }
    if (num >= 9001 && num <= 9500) {
      return 'BredaMenarinibus Vivacity+ / Citymood';
    }
    return 'Menarinibus Citymood 12';
  }

  async function fetchRomeTripUpdatesMap(): Promise<Record<string, any>> {
    const now = Date.now();
    if (romeTripUpdatesCache.timestamp > 0 && (now - romeTripUpdatesCache.timestamp) < 15000) {
      return romeTripUpdatesCache.map;
    }
    try {
      const res = await fetch('https://romamobilita.it/sites/default/files/rome_rtgtfs_trip_updates_feed.pb', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(12000)
      }).catch(() => null);
      if (!res || !res.ok) return romeTripUpdatesCache.map;
      const buf = await res.arrayBuffer();
      const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buf));
      const map: Record<string, any> = {};
      for (const ent of feed.entity) {
        if (ent.tripUpdate && ent.tripUpdate.trip && ent.tripUpdate.trip.tripId) {
          map[ent.tripUpdate.trip.tripId] = ent.tripUpdate;
        }
      }
      romeTripUpdatesCache = { map, timestamp: now };
      return map;
    } catch (_e: any) {
      return romeTripUpdatesCache.map;
    }
  }

  let isRomeSyncing = false;
  async function updateRomeVehiclesFromUpstream(): Promise<any[]> {
    if (isRomeSyncing) return romeVehiclesCache.data;
    isRomeSyncing = true;
    const now = Date.now();
    const backupFile = path.join(process.cwd(), 'cache', 'rome_vehicles_backup.json');

    try {
      const [posRes, tripUpdatesMap] = await Promise.all([
        fetch('https://romamobilita.it/sites/default/files/rome_rtgtfs_vehicle_positions_feed.pb', {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: AbortSignal.timeout(12000)
        }).catch(() => null),
        fetchRomeTripUpdatesMap().catch(() => ({}))
      ]);

      if (!posRes || !posRes.ok) {
        // Fallback: keep existing memory cache or load disk backup silently
        if (romeVehiclesCache.data.length === 0 && fs.existsSync(backupFile)) {
          try {
            const diskContent = fs.readFileSync(backupFile, 'utf8');
            const parsed = JSON.parse(diskContent);
            if (Array.isArray(parsed) && parsed.length > 0) {
              romeVehiclesCache = { data: parsed, timestamp: romeBackupTimestamp(parsed, backupFile) };
              romeVehiclesSource = 'backup';
            }
          } catch (_e) {}
        }
        return romeVehiclesCache.data;
      }

      const buf = await posRes.arrayBuffer();
      const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buf));
      const stopsMap = await ensureRomeStopsMap();
      const shapesData = ensureRomeShapesData();
      const tripsMap = romeTripsMap;

      const formattedVehicles = feed.entity.map((ent: any, idx: number) => {
        const v = ent.vehicle || {};
        const trip = v.trip || {};
        const pos = v.position || {};
        const veh = v.vehicle || {};
        const tripId = trip.tripId || '';
        const routeId = String(trip.routeId || '').trim();
        const sideNum = veh.label ? String(veh.label).trim() : (veh.id ? String(veh.id).trim() : (tripId ? String(tripId).split('-')[0] : String(idx + 1)));

        const lat = pos.latitude;
        const lng = pos.longitude;
        if (!lat || !lng || isNaN(lat) || isNaN(lng)) return null;

        const tu = tripId ? tripUpdatesMap[tripId] : null;
        let delaySec = 0;
        const currentStopId = String(v.stopId || '');
        if (tu?.stopTimeUpdate && Array.isArray(tu.stopTimeUpdate) && tu.stopTimeUpdate.length > 0) {
          const matchStop = currentStopId ? tu.stopTimeUpdate.find((st: any) => String(st.stopId) === currentStopId) : null;
          if (matchStop) {
            delaySec = typeof matchStop.arrival?.delay === 'number' ? matchStop.arrival.delay : (typeof matchStop.departure?.delay === 'number' ? matchStop.departure.delay : 0);
          } else {
            const firstValid = tu.stopTimeUpdate.find((st: any) => typeof st.arrival?.delay === 'number' || typeof st.departure?.delay === 'number');
            if (firstValid) {
              delaySec = typeof firstValid.arrival?.delay === 'number' ? firstValid.arrival.delay : (typeof firstValid.departure?.delay === 'number' ? firstValid.departure.delay : 0);
            } else if (typeof tu.delay === 'number') {
              delaySec = tu.delay;
            }
          }
        } else if (tu && typeof tu.delay === 'number') {
          delaySec = tu.delay;
        }

        let delayMin = Math.round(delaySec / 60);

        // Sanitize Rome delay outliers and layover offsets
        // Negative delays in ATAC feed (< -2 min) represent terminal layovers or depot hold times
        if (delayMin < -2 || delayMin > 45) {
          delayMin = 0;
          delaySec = 0;
        } else if (Math.abs(delayMin) <= 1) {
          delayMin = 0;
          delaySec = 0;
        }

        let type: 'tram' | 'bus' | 'skm' | 'trolleybus' | 'metro' = 'bus';
        const upperRoute = routeId.toUpperCase();
        if (['MA', 'MB', 'MB1', 'MC', 'METRO A', 'METRO B', 'METRO C'].includes(upperRoute)) {
          type = 'metro';
        } else if (['2', '3', '5', '8', '14', '19'].includes(routeId)) {
          type = 'tram';
        } else if (routeId === '74') {
          type = 'trolleybus';
        }

        let statusState: 'przed_czasem' | 'punktualny' | 'opozniony' | 'przerwa' = 'punktualny';
        if (delayMin >= 3) statusState = 'opozniony';
        else if (delayMin <= -2) statusState = 'przed_czasem';

        const stopId = String(v.stopId || '');
        const currStop = stopId && stopsMap[stopId] ? stopsMap[stopId].name : null;

        // Exact headsign and direction resolution from GTFS
        const tripInfo = tripId ? tripsMap[tripId] : null;
        const routeObj = shapesData[routeId] || shapesData[upperRoute] || {};
        let headsign = tripInfo?.headsign || '';
        const directionId = tripInfo?.dirId || '0';
        if (!headsign) {
          if (directionId === '1' && routeObj.direction1?.headsign) {
            headsign = routeObj.direction1.headsign;
          } else if (routeObj.direction0?.headsign) {
            headsign = routeObj.direction0.headsign;
          } else {
            headsign = routeObj.longName || routeId || 'Roma';
          }
        }

        const model = identifyRomeModel(routeId, sideNum, type);
        const carrier = (parseInt(sideNum, 10) >= 9000 || upperRoute.startsWith('0')) ? 'Roma TPL' : 'ATAC S.p.A. Roma';
        const brigade = tripId ? tripId.split('-')[1] || '' : '';

        return {
          id: `RM_${sideNum || tripId || idx}`,
          lineId: routeId || 'ATAC',
          line: routeId || 'ATAC',
          routeId: routeId,
          tripId: tripId,
          type: (type === 'trolleybus') ? 'bus' : type,
          vehicleType: type,
          model: model,
          sideNumber: sideNum,
          brigade: brigade,
          brygada: brigade,
          speed: typeof pos.speed === 'number' ? Math.round(pos.speed) : 0,
          delayMinutes: delayMin,
          delaySeconds: delaySec,
          direction: headsign,
          headsign: headsign,
          destination: headsign,
          directionId: directionId,
          // GTFS-RT protobuf decodes a missing bearing as 0 — treat 0 as
          // absent and derive the direction from the trip GTFS shape.
          bearing: (typeof pos.bearing === 'number' && pos.bearing !== 0) ? pos.bearing
            : shapeBearingAt(
                (directionId === '1' ? routeObj.direction1?.path : routeObj.direction0?.path) || routeObj.path,
                lat, lng),
          heading: (typeof pos.bearing === 'number' && pos.bearing !== 0) ? pos.bearing
            : shapeBearingAt(
                (directionId === '1' ? routeObj.direction1?.path : routeObj.direction0?.path) || routeObj.path,
                lat, lng),
          lat: lat,
          lng: lng,
          latitude: lat,
          longitude: lng,
          carrier: carrier,
          operator: carrier,
          statusState: statusState,
          wheelchairRamp: true,
          airConditioning: true,
          hasUsb: true,
          transportBicycles: type === 'metro' || type === 'tram',
          cityName: 'Roma',
          regionId: 'rome',
          companyCode: 'ATAC',
          organizerCode: 'Roma Mobilità',
          isNoCourse: false,
          isOffline: false,
          pathIndex: 0,
          movingForward: true,
          lastStopName: currStop,
          nextStopName: null,
          updatedAt: v.timestamp ? new Date(parseInt(v.timestamp, 10) * 1000).toISOString() : new Date().toISOString()
        };
      }).filter(Boolean);

      if (formattedVehicles.length > 0) {
        romeVehiclesCache = { data: formattedVehicles, timestamp: now };
        romeVehiclesSource = 'live';
        try {
          fs.writeFileSync(backupFile, JSON.stringify(formattedVehicles), 'utf8');
        } catch (_err) {}
      }
      return romeVehiclesCache.data;
    } catch (_err) {
      return romeVehiclesCache.data;
    } finally {
      isRomeSyncing = false;
    }
  }

  // Background interval to keep Rome live positions fresh
  setTimeout(() => {
    updateRomeVehiclesFromUpstream();
  }, 1000);
  setInterval(() => {
    updateRomeVehiclesFromUpstream();
  }, 35000);

  // MILANO (MILAN) INTEGRATION
  let milanoStopsCache: { list: any[]; map: Record<string, any>; timestamp: number } = { list: [], map: {}, timestamp: 0 };
  let milanoRoutesCache: { list: any[]; map: Record<string, any>; timestamp: number } = { list: [], map: {}, timestamp: 0 };
  let milanoShapesCache: Record<string, { path: [number, number][]; stops: any[] }> = {};

  async function ensureMilanoData() {
    if (milanoStopsCache.list.length > 0) return;
    try {
      const stopsPath = staticPath('milano_stops.geojson');
      const surfPath = staticPath('milano_surface.geojson');
      
      if (!fs.existsSync(stopsPath) || !fs.existsSync(surfPath)) {
        console.error('[Milano] Missing GeoJSON cache files');
        return;
      }
      
      const stopsData = JSON.parse(fs.readFileSync(stopsPath, 'utf8'));
      const surfData = JSON.parse(fs.readFileSync(surfPath, 'utf8'));
      
      // Parse stops
      const stopsMap: Record<string, any> = {};
      const stopsList: any[] = [];
      stopsData.features.forEach((f: any) => {
        if (!f.geometry || !f.geometry.coordinates) return;
        const idAmat = String(f.properties.id_amat);
        const stopObj = {
          id: `MILANO_STOP_${idAmat}`,
          name: f.properties.ubicazione || `Stop ${idAmat}`,
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
          code: idAmat,
          linee: f.properties.linee || '',
          cityName: 'Milano',
          zoneId: 'Milano'
        };
        stopsMap[idAmat] = stopObj;
        stopsList.push(stopObj);
      });
      
      milanoStopsCache = { list: stopsList, map: stopsMap, timestamp: Date.now() };
      
      // Group surface features by percorso and order by num (sequence)
      const percorsoMap: Record<string, { seq: number; stopId: string }[]> = {};
      surfData.features.forEach((f: any) => {
        const p = f.properties.percorso;
        const seq = parseInt(f.properties.num, 10);
        const stopId = String(f.properties.id_ferm);
        if (!p || isNaN(seq)) return;
        if (!percorsoMap[p]) percorsoMap[p] = [];
        percorsoMap[p].push({ seq, stopId });
      });
      
      // Resolve lineIds for each percorso, and build unique routes
      const linesMap: Record<string, { percorsoId: string; stops: string[] }[]> = {};
      Object.keys(percorsoMap).forEach(p => {
        const sorted = percorsoMap[p].sort((a, b) => a.seq - b.seq).map(s => s.stopId);
        if (sorted.length < 2) return;
        
        // Count lines at each stop to find most common line for this percorso
        const lineCounts: Record<string, number> = {};
        sorted.forEach(stopId => {
          const linesStr = stopsMap[stopId]?.linee || '';
          linesStr.split(',').map((l: string) => l.trim()).forEach((l: string) => {
            if (l) lineCounts[l] = (lineCounts[l] || 0) + 1;
          });
        });
        
        let bestLine: string | null = null;
        let maxCount = 0;
        Object.keys(lineCounts).forEach(l => {
          if (lineCounts[l] > maxCount) {
            maxCount = lineCounts[l];
            bestLine = l;
          }
        });
        
        if (bestLine) {
          if (!linesMap[bestLine]) linesMap[bestLine] = [];
          linesMap[bestLine].push({ percorsoId: p, stops: sorted });
        }
      });
      
      // Create the final routes and cache their shapes
      const routesList: any[] = [];
      const routesMap: Record<string, any> = {};
      const tramLinesSet = new Set(['1', '2', '3', '4', '5', '7', '9', '10', '12', '14', '15', '16', '19', '24', '27', '31', '33']);
      
      Object.keys(linesMap).forEach(lineId => {
        // Pick the variant with the most stops as the main variant for metadata
        const variants = linesMap[lineId];
        variants.sort((a, b) => b.stops.length - a.stops.length);
        const mainVariant = variants[0];
        
        const firstStopId = mainVariant.stops[0];
        const lastStopId = mainVariant.stops[mainVariant.stops.length - 1];
        const originName = stopsMap[firstStopId]?.name || 'Milano';
        const destName = stopsMap[lastStopId]?.name || 'Milano';
        const title = `${originName} - ${destName}`;
        
        const isTram = tramLinesSet.has(lineId);
        const routeObj = {
          lineId,
          name: lineId,
          type: isTram ? 'tram' : 'bus',
          color: isTram ? '#ea580c' : '#2563eb', // Orange for tram, Blue for bus
          title,
          origin: originName,
          destination: destName,
          variantsCount: variants.length
        };
        
        routesList.push(routeObj);
        routesMap[lineId] = routeObj;
        
        // Cache shapes for each line
        const pathCoords: [number, number][] = mainVariant.stops.map(sid => {
          const s = stopsMap[sid];
          return s ? [s.lat, s.lng] : null;
        }).filter((c): c is [number, number] => c !== null);
        
        const routeStops = mainVariant.stops.map(sid => stopsMap[sid]).filter(Boolean);
        
        milanoShapesCache[lineId] = {
          path: pathCoords,
          stops: routeStops
        };
      });
      
      milanoRoutesCache = { list: routesList, map: routesMap, timestamp: Date.now() };
      console.log(`[Milano] Loaded ${stopsList.length} stops, ${routesList.length} routes from GeoJSON files`);
    } catch (err) {
      console.error('[Milano] Error loading or parsing GeoJSON data:', err);
    }
  }

  // Prawdziwa geometria trasy po ulicach dla miast bez shapes w GTFS
  // (Ostrawa: mpvnet zwraca tylko przystanki; Mediolan: shapes.txt AMAT
  // jest zakodowane/uszkodzone). OSRM prowadzi linię ulicami przez
  // przystanki kursu — jak shape z GTFS w polskiej wersji. Wynik
  // cache'owany w pamięci i na dysku (cache/osrm_shapes.json), więc
  // OSRM jest pytany raz na linię/kierunek.
  const osrmShapesCache = new Map<string, [number, number][]>();
  let osrmShapesDisk: Record<string, [number, number][]> | null = null;
  function simplifyLatLng(pts: [number, number][], tol: number): [number, number][] {
    if (pts.length <= 2) return pts;
    const keep = new Array<boolean>(pts.length).fill(false);
    keep[0] = true; keep[pts.length - 1] = true;
    const stack: [number, number][] = [[0, pts.length - 1]];
    while (stack.length > 0) {
      const [a, b] = stack.pop()!;
      const pa = pts[a]; const pb = pts[b];
      const dx = pb[1] - pa[1]; const dy = pb[0] - pa[0];
      const len = Math.hypot(dx, dy);
      let maxDist = 0; let maxIdx = -1;
      for (let i = a + 1; i < b; i++) {
        const p = pts[i];
        const dist = len === 0
          ? Math.hypot(p[1] - pa[1], p[0] - pa[0])
          : Math.abs(dy * p[1] - dx * p[0] + pb[1] * pa[0] - pb[0] * pa[1]) / len;
        if (dist > maxDist) { maxDist = dist; maxIdx = i; }
      }
      if (maxIdx > 0 && maxDist > tol) {
        keep[maxIdx] = true;
        stack.push([a, maxIdx], [maxIdx, b]);
      }
    }
    return pts.filter((_, i) => keep[i]);
  }
  async function osrmRoutePath(
    cacheKey: string,
    stops: { lat: number; lng: number }[],
  ): Promise<[number, number][] | null> {
    if (stops.length < 2) return null;
    const hit = osrmShapesCache.get(cacheKey);
    if (hit) return hit;
    if (!osrmShapesDisk) {
      try {
        osrmShapesDisk = JSON.parse(fs.readFileSync(
          path.join(process.cwd(), 'cache', 'osrm_shapes.json'), 'utf8'));
      } catch { osrmShapesDisk = {}; }
    }
    const disk = osrmShapesDisk[cacheKey];
    if (disk && disk.length >= 2) {
      osrmShapesCache.set(cacheKey, disk);
      return disk;
    }
    try {
      const coords: [number, number][] = [];
      // OSRM demo przyjmuje ograniczoną liczbę waypointów — paczki po 40
      // przystanków z zakładką na ostatnim punkcie.
      for (let start = 0; start < stops.length - 1; start += 39) {
        const chunk = stops.slice(start, start + 40);
        const wp = chunk.map(s => `${s.lng},${s.lat}`).join(';');
        const resp = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${wp}?overview=full&geometries=geojson`,
          { headers: { 'User-Agent': 'Albatrosova/1.0' }, signal: AbortSignal.timeout(15000) });
        if (!resp.ok) return null;
        const json: any = await resp.json();
        const line = json?.routes?.[0]?.geometry?.coordinates;
        if (!Array.isArray(line) || line.length < 2) return null;
        for (const [lng, lat] of line) {
          const pt: [number, number] = [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6];
          const last = coords[coords.length - 1];
          if (!last || last[0] !== pt[0] || last[1] !== pt[1]) coords.push(pt);
        }
      }
      if (coords.length < 2) return null;
      const pathPts = simplifyLatLng(coords, 0.00003);
      osrmShapesCache.set(cacheKey, pathPts);
      osrmShapesDisk[cacheKey] = pathPts;
      try {
        fs.writeFileSync(path.join(process.cwd(), 'cache', 'osrm_shapes.json'),
          JSON.stringify(osrmShapesDisk));
      } catch { /* cache dyskowy jest tylko przyspieszeniem */ }
      return pathPts;
    } catch {
      return null;
    }
  }

  // Set up Milan endpoints
  app.get('/api/milano/stops', async (req, res) => {
    await ensureMilanoData();
    res.json({ success: true, count: milanoStopsCache.list.length, stops: milanoStopsCache.list });
  });

  app.get('/api/milano/routes', async (req, res) => {
    await ensureMilanoData();
    res.json({ success: true, count: milanoRoutesCache.list.length, routes: milanoRoutesCache.list });
  });

  // Przystanki kursu per kierunek z GTFS AMAT (cache/milano_shapes.json,
  // scripts/build_gtfs_shapes.py); geometria shapes.txt tego feedu jest
  // zakodowana, więc linię prowadzi OSRM ulicami przez przystanki.
  let milanoGtfsShapes: Record<string, any> | null = null;
  app.get('/api/milano/route-shape', async (req, res) => {
    await ensureMilanoData();
    const lineId = req.query.lineId as string;
    const direction = String(req.query.direction || '').trim().toLowerCase();
    if (!milanoGtfsShapes) {
      try {
        milanoGtfsShapes = JSON.parse(fs.readFileSync(
          staticPath('milano_shapes.json'), 'utf8'));
      } catch { milanoGtfsShapes = {}; }
    }
    const gtfs = lineId ? milanoGtfsShapes[lineId] : null;
    if (gtfs) {
      const dirs = [gtfs['0'], gtfs['1']].filter(Boolean);
      let chosen = dirs[0];
      if (direction && dirs.length > 1) {
        const score = (d: any) => {
          const h = String(d?.headsign || '').toLowerCase();
          return h === direction ? 2 : (h && (h.includes(direction) || direction.includes(h)) ? 1 : 0);
        };
        if (score(dirs[1]) > score(dirs[0])) chosen = dirs[1];
      }
      if (chosen?.stops?.length >= 2) {
        const stops = chosen.stops.map((s: any) => ({ ...s, cityName: 'Milano' }));
        const osrmPath = await osrmRoutePath(
          `milano:${lineId}:${chosen.headsign}`, stops);
        const pathPts = osrmPath ?? stops.map((s: any) => [s.lat, s.lng]);
        return res.json({
          success: true,
          lineId,
          shapeId: `MI_SHAPE_${lineId}`,
          pointCount: pathPts.length,
          path: pathPts,
          stops,
          headsign: chosen.headsign,
          destination: chosen.headsign,
          cityName: 'Milano'
        });
      }
    }
    if (!lineId || !milanoShapesCache[lineId]) {
      return res.status(404).json({ success: false, message: `Route shape for line ${lineId} not found` });
    }
    const shape = milanoShapesCache[lineId];
    const osrmPath = await osrmRoutePath(
      `milano:${lineId}:percorso`, shape.stops);
    res.json({
      success: true,
      lineId,
      shapeId: `MI_SHAPE_${lineId}`,
      pointCount: (osrmPath ?? shape.path).length,
      path: osrmPath ?? shape.path,
      stops: shape.stops,
      cityName: 'Milano'
    });
  });

  // Milano has no public vehicle GPS feed: never simulate positions.
  // Contract: empty list + gps:false/noGps:true; real waiting times are at
  // GET /api/milano/departures?stopId=<id_amat>.
  app.get('/api/milano/vehicles', async (req, res) => {
    res.json({
      success: true,
      gps: false,
      noGps: true,
      count: 0,
      vehicles: [],
      cityName: 'Milano',
      message: 'ATM Milano does not publish live vehicle GPS positions. Use /api/milano/departures?stopId=<stop code> for real waiting times.'
    });
  });

  // Real waiting times from GiroMilano (ATM) — public, no API key.
  // Undocumented endpoint used by giromilano.atm.it; may change without notice.
  // stopId = AMAT stop code (id_amat from /api/milano/stops, MILANO_STOP_ prefix ok).
  const milanoDeparturesCache = new Map<string, { data: any; timestamp: number }>();
  app.get('/api/milano/departures', async (req, res) => {
    const stopId = String(req.query.stopId || req.query.code || '').trim().replace(/^MILANO_STOP_/i, '');
    if (!/^\d+$/.test(stopId)) {
      return res.status(400).json({ success: false, gps: false, noGps: true, error: 'Missing or invalid stopId (numeric AMAT stop code)' });
    }
    const cached = milanoDeparturesCache.get(stopId);
    if (cached && Date.now() - cached.timestamp < 20000) {
      return res.json({ ...cached.data, cached: true, dataAgeSeconds: Math.round((Date.now() - cached.timestamp) / 1000) });
    }
    try {
      // Akamai in front of giromilano.atm.it blocks some egress IPs with
      // 403 and lets others through, so a retry usually lands on a
      // working route. Endpoint itself is unchanged (same tpPortal path
      // current GiroMilano clients use).
      let resp: Response | null = null;
      let lastStatus = 0;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 350));
        resp = await fetch(`https://giromilano.atm.it/proxy.tpportal/api/tpPortal/geodata/pois/stops/${encodeURIComponent(stopId)}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
            'Referer': 'https://giromilano.atm.it/'
          },
          signal: AbortSignal.timeout(8000)
        });
        if (resp.ok) break;
        lastStatus = resp.status;
        resp = null;
      }
      if (!resp) throw new Error(`GiroMilano HTTP ${lastStatus}`);
      const json: any = await resp.json();
      const departures = (Array.isArray(json?.Lines) ? json.Lines : []).map((entry: any) => {
        const waitMessage = String(entry?.WaitMessage || '').trim();
        const waitMatch = waitMessage.match(/^(\d+)\s*min/i);
        return {
          line: entry?.Line?.LineCode || entry?.Line?.LineId || '',
          lineId: entry?.Line?.LineCode || entry?.Line?.LineId || '',
          description: entry?.Line?.LineDescription || '',
          direction: entry?.Direction || '',
          waitMessage,
          waitMinutes: waitMatch ? parseInt(waitMatch[1], 10) : null,
          countdown: waitMatch ? parseInt(waitMatch[1], 10) : null,
          realtime: true
        };
      }).filter((d: any) => d.line);
      const payload = {
        success: true,
        gps: false,
        noGps: true,
        cached: false,
        dataAgeSeconds: 0,
        cityName: 'Milano',
        stopId,
        stopName: json?.Description || '',
        count: departures.length,
        departures
      };
      milanoDeparturesCache.set(stopId, { data: payload, timestamp: Date.now() });
      return res.json(payload);
    } catch (err: any) {
      console.warn('[Milano] GiroMilano waiting times failed:', err?.message);
      if (cached) {
        return res.json({ ...cached.data, cached: true, dataAgeSeconds: Math.round((Date.now() - cached.timestamp) / 1000) });
      }
      const detail = String(err?.message || '');
      return res.status(502).json({
        success: false, gps: false, noGps: true, departures: [],
        error: detail.includes('403')
          ? 'ATM (GiroMilano) blokuje zapytania z tego serwera (HTTP 403) — czasy oczekiwania chwilowo niedostępne.'
          : 'GiroMilano waiting times unavailable'
      });
    }
  });

  // API: Rome Vehicles (Positions + Trip Updates merged)
  // Contract: gps:true. Backup/cached data carries cached/stale/dataAgeSeconds;
  // data older than BACKUP_MAX_AGE_MS is NOT served as live (empty list + stale:true).
  app.get('/api/rome/vehicles', async (req, res) => {
    const respond = () => {
      const age = dataAgeFields(romeVehiclesCache.timestamp, romeVehiclesSource === 'backup');
      if (age.stale) {
        return res.json({
          success: true, gps: true, noGps: false, ...age, cached: true,
          source: romeVehiclesSource, count: 0, vehicles: [],
          message: 'Rome live feed unavailable and backup is older than 10 minutes; not serving stale positions.'
        });
      }
      return res.json({
        success: true, gps: true, noGps: false, ...age,
        source: romeVehiclesSource,
        count: romeVehiclesCache.data.length,
        vehicles: romeVehiclesCache.data
      });
    };
    try {
      const now = Date.now();

      // If cache is empty, try loading backup (keeping its real data age)
      if (romeVehiclesCache.data.length === 0) {
        const backupFile = path.join(process.cwd(), 'cache', 'rome_vehicles_backup.json');
        if (fs.existsSync(backupFile)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
            if (Array.isArray(parsed) && parsed.length > 0) {
              romeVehiclesCache = { data: parsed, timestamp: romeBackupTimestamp(parsed, backupFile) };
              romeVehiclesSource = 'backup';
            }
          } catch (_e) {}
        }
      }

      if (romeVehiclesCache.data.length === 0 || now - romeVehiclesCache.timestamp > BACKUP_MAX_AGE_MS) {
        // Nothing usable: wait for one upstream attempt before answering.
        await updateRomeVehiclesFromUpstream();
      } else if (now - romeVehiclesCache.timestamp > 25000) {
        updateRomeVehiclesFromUpstream().catch(() => {});
      }

      return respond();
    } catch (_err: any) {
      return respond();
    }
  });

  // Ensure Rome stops map
  async function ensureRomeStopsMap(): Promise<Record<string, any>> {
    if (romeStopsCache.list.length > 0) return romeStopsCache.map;
    const cacheFile = staticPath('rome_stops.json');
    const cacheMapFile = staticPath('rome_stops_map.json');
    if (fs.existsSync(cacheFile)) {
      try {
        const list = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        const map = fs.existsSync(cacheMapFile)
          ? JSON.parse(fs.readFileSync(cacheMapFile, 'utf8'))
          : Object.fromEntries(list.map((st: any) => [st.id, st]));
        romeStopsCache = { list, map, timestamp: Date.now() };
        return map;
      } catch (e) {}
    }
    return {};
  }

  // API: Rome Stops
  app.get('/api/rome/stops', async (req, res) => {
    try {
      if (romeStopsCache.list.length > 0) {
        return res.json({ success: true, count: romeStopsCache.list.length, stops: romeStopsCache.list });
      }
      const cacheFile = staticPath('rome_stops.json');
      if (fs.existsSync(cacheFile)) {
        const list = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        romeStopsCache.list = list;
        return res.json({ success: true, count: list.length, stops: list });
      }
      res.json({ success: true, count: 0, stops: [] });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API: Rome Routes
  app.get('/api/rome/routes', async (req, res) => {
    try {
      if (romeRoutesCache.data.length > 0) {
        return res.json({ success: true, count: romeRoutesCache.data.length, routes: romeRoutesCache.data });
      }
      const cacheFile = staticPath('rome_routes.json');
      if (fs.existsSync(cacheFile)) {
        const routes = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        romeRoutesCache.data = routes;
        return res.json({ success: true, count: routes.length, routes: routes });
      }
      res.json({ success: true, count: 0, routes: [] });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API: Rome Service Alerts
  app.get('/api/rome/alerts', async (req, res) => {
    try {
      const now = Date.now();
      if (romeAlertsCache.data.length > 0 && (now - romeAlertsCache.timestamp) < 30000) {
        return res.json({ success: true, count: romeAlertsCache.data.length, alerts: romeAlertsCache.data });
      }
      const alertRes = await fetch('https://romamobilita.it/sites/default/files/rome_rtgtfs_service_alerts_feed.pb', {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(6000)
      });
      if (!alertRes.ok) {
        return res.json({ success: true, count: romeAlertsCache.data.length, alerts: romeAlertsCache.data });
      }
      const buf = await alertRes.arrayBuffer();
      const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buf));
      const formattedAlerts = feed.entity.map((ent: any) => {
        const a = ent.alert || {};
        const header = a.headerText?.translation?.[0]?.text || '';
        const desc = a.descriptionText?.translation?.[0]?.text || '';
        const routes = (a.informedEntity || []).map((e: any) => e.routeId).filter(Boolean);
        return {
          id: ent.id,
          cause: a.cause || 'UNKNOWN_CAUSE',
          effect: a.effect || 'UNKNOWN_EFFECT',
          header: header,
          description: desc,
          affectedRoutes: routes,
          activePeriods: a.activePeriod || []
        };
      });
      romeAlertsCache = { data: formattedAlerts, timestamp: now };
      res.json({ success: true, count: formattedAlerts.length, alerts: formattedAlerts });
    } catch (err: any) {
      res.json({ success: true, count: romeAlertsCache.data.length, alerts: romeAlertsCache.data });
    }
  });


  // API: Rome Departures — predicted times from the Roma Mobilita
  // GTFS-RT TripUpdates feed (same feed that supplies vehicle delays).
  // Only trips the feed currently predicts are listed; the headsign is
  // the trip's last predicted stop.
  app.get('/api/rome/departures', async (req, res) => {
    const stopId = String(req.query.stopId || '').trim();
    if (!stopId) return res.status(400).json({ success: false, message: 'Missing stopId' });
    try {
      const [tripUpdatesMap, stopsMap] = await Promise.all([
        fetchRomeTripUpdatesMap(),
        ensureRomeStopsMap()
      ]);
      const nowSec = Math.floor(Date.now() / 1000);
      const departures: any[] = [];
      for (const tu of Object.values(tripUpdatesMap) as any[]) {
        const updates = Array.isArray(tu?.stopTimeUpdate) ? tu.stopTimeUpdate : [];
        const match = updates.find((u: any) => String(u.stopId || '') === stopId);
        if (!match) continue;
        const time = Number(match.departure?.time || match.arrival?.time || 0);
        if (!time || time < nowSec - 120 || time > nowSec + 2 * 3600) continue;
        const routeId = String(tu.trip?.routeId || '').trim();
        if (!routeId) continue;
        const lastStopId = String(updates[updates.length - 1]?.stopId || '');
        const headsign = stopsMap[lastStopId]?.name || routeId;
        const delaySecRaw = typeof match.departure?.delay === 'number'
          ? match.departure.delay
          : (typeof match.arrival?.delay === 'number' ? match.arrival.delay : null);
        // ATAC negative delays beyond -2 min are terminal layovers,
        // not earliness — report unknown instead of a fake value.
        const delayMinutes = delaySecRaw === null
          ? null
          : (Math.round(delaySecRaw / 60) < -2 || Math.round(delaySecRaw / 60) > 45
            ? null
            : Math.round(delaySecRaw / 60));
        const upper = routeId.toUpperCase();
        const type = ['MA', 'MB', 'MB1', 'MC'].includes(upper) ? 'metro'
          : ['2', '3', '5', '8', '14', '19'].includes(routeId) ? 'tram' : 'bus';
        departures.push({
          line: routeId, lineId: routeId, routeShortName: routeId,
          headsign, destination: headsign, direction: headsign,
          time: new Intl.DateTimeFormat('pl-PL', {
            timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
          }).format(new Date(time * 1000)),
          minutesUntil: Math.max(0, Math.round((time - nowSec) / 60)),
          delayMinutes,
          type, tripId: String(tu.trip?.tripId || ''), cityName: 'Roma'
        });
      }
      departures.sort((a, b) => a.minutesUntil - b.minutesUntil);
      return res.json({ success: true, cityName: 'Roma', stopId, departures: departures.slice(0, 30) });
    } catch (err: any) {
      return res.status(502).json({ success: false, message: String(err?.message || 'Departures unavailable'), departures: [] });
    }
  });

  // API: Rome Route Shape & Stops
  app.get('/api/rome/route-shape', async (req, res) => {
    try {
      const lineId = String(req.query.lineId || '').trim();
      const tripId = String(req.query.tripId || '').trim();
      const direction = String(req.query.direction || req.query.directionId || '').trim();
      if (!lineId && !tripId) return res.status(400).json({ success: false, message: 'Missing lineId or tripId' });

      ensureRomeShapesData();
      const cleanLine = lineId.replace(/^ROME_/i, '').replace(/^RM_/i, '').replace(/^ROM_/i, '').split('/')[0].trim();
      const upperLine = cleanLine.toUpperCase();
      
      let routeData = romeShapesByRoute[cleanLine] || romeShapesByRoute[upperLine];
      if (!routeData && tripId && romeTripsMap[tripId]) {
        const mappedRoute = romeTripsMap[tripId].routeId;
        routeData = romeShapesByRoute[mappedRoute] || romeShapesByRoute[mappedRoute.toUpperCase()];
      }

      if (!routeData) {
        // Search in keys case-insensitively
        const foundKey = Object.keys(romeShapesByRoute).find(k => k.toUpperCase() === upperLine);
        if (foundKey) routeData = romeShapesByRoute[foundKey];
      }

      if (!routeData) {
        return res.status(404).json({ success: false, message: `Route shape not found for ${lineId}` });
      }

      let selectedDir = (direction === '1' || direction === 'true') ? routeData.direction1 : routeData.direction0;
      if (direction && direction !== '0' && direction !== '1' && routeData.direction0 && routeData.direction1) {
        const wanted = direction.trim().toLowerCase();
        const score = (d: any) => {
          const h = String(d?.headsign || '').trim().toLowerCase();
          return h === wanted ? 2 : (h && (h.includes(wanted) || wanted.includes(h)) ? 1 : 0);
        };
        if (score(routeData.direction1) > score(routeData.direction0)) selectedDir = routeData.direction1;
        else if (score(routeData.direction0) > 0) selectedDir = routeData.direction0;
      }
      if (tripId && romeTripsMap[tripId] && romeTripsMap[tripId].dirId === '1') {
        selectedDir = routeData.direction1;
      } else if (tripId && romeTripsMap[tripId] && romeTripsMap[tripId].dirId === '0') {
        selectedDir = routeData.direction0;
      }

      const pathCoords = (selectedDir && selectedDir.path && selectedDir.path.length >= 2) ? selectedDir.path : (routeData.path || []);
      const stops = (selectedDir && selectedDir.stops && selectedDir.stops.length > 0) ? selectedDir.stops : (routeData.stops || []);
      const headsign = (selectedDir && selectedDir.headsign) || routeData.direction0?.headsign || routeData.longName || cleanLine;

      const responseObj = {
        success: pathCoords.length >= 2,
        lineId: cleanLine,
        shapeId: `ROME_${cleanLine}`,
        pointCount: pathCoords.length,
        path: pathCoords,
        stops: stops,
        headsign: headsign,
        destination: headsign,
        cityName: 'Roma',
        partial: romeShapesSource === 'gtfs-partial',
        shapesSource: romeShapesSource
      };

      res.json(responseObj);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // OSTRAVA (DPO / ODIS) REAL-TIME TRANSIT API ENGINE
  let ostravaVehiclesCache: { data: any[]; timestamp: number } = { data: [], timestamp: 0 };
  let ostravaStopsCache: { data: Record<string, any>; list: any[]; timestamp: number } = { data: {}, list: [], timestamp: 0 };
  let ostravaRoutesCache: { list: any[]; timestamp: number } = { list: [], timestamp: 0 };
  const ostravaShapesCache = new Map<string, { data: any; timestamp: number }>();

  // GPS is absolute: positions come only from MPVnet GPS, never estimated
  // along the route. But MPVnet occasionally emits a wild sample when GPS
  // scatter is large (ico "a_velkyrozptyl.png"; e.g. tram 1778 jumped
  // 20 km south for one refresh on 2026-12-25, then back). A physically
  // impossible jump is held at the last accepted GPS position; a far
  // position is accepted only after 3 consecutive consistent samples
  // (real relocation / new course).
  const ostravaLastGoodGps = new Map<string, { lat: number; lng: number; at: number; fixAt?: number }>();
  const ostravaPendingJump = new Map<string, { lat: number; lng: number; count: number }>();
  function guardOstravaGps(vehicles: any[], nowMs: number): any[] {
    const distM = (aLat: number, aLng: number, bLat: number, bLng: number) =>
      Math.hypot((aLat - bLat) * 111320, (aLng - bLng) * 111320 * Math.cos((aLat * Math.PI) / 180));
    for (const [id, e] of ostravaLastGoodGps) {
      if (nowMs - e.at > 10 * 60 * 1000) { ostravaLastGoodGps.delete(id); ostravaPendingJump.delete(id); }
    }
    const fixAtOf = (v: any): number | undefined => {
      const m = String(v.updatedAt || '').match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
      return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]).getTime() : undefined;
    };
    return vehicles.map((v: any) => {
      const prev = ostravaLastGoodGps.get(v.id);
      const fixAt = fixAtOf(v);
      if (!prev) {
        ostravaLastGoodGps.set(v.id, { lat: v.lat, lng: v.lng, at: nowMs, fixAt });
        return v;
      }
      const d = distM(v.lat, v.lng, prev.lat, prev.lng);
      // Prefer the GPS fix timestamps: upstream fixes can be older than
      // the fetch interval (trains report in big steps).
      const dtSec = Math.max(1, ((fixAt && prev.fixAt && fixAt > prev.fixAt) ? fixAt - prev.fixAt : nowMs - prev.at) / 1000);
      const maxSpeedMs = (v.vehicleType === 'skm' || v.type === 'train') ? 61 : 39; // 220 / 140 km/h
      if (d > 600 && d / dtSec > maxSpeedMs) {
        const cand = ostravaPendingJump.get(v.id);
        if (cand && distM(v.lat, v.lng, cand.lat, cand.lng) < 500) cand.count += 1;
        else ostravaPendingJump.set(v.id, { lat: v.lat, lng: v.lng, count: 1 });
        if ((ostravaPendingJump.get(v.id)?.count || 0) >= 3) {
          ostravaPendingJump.delete(v.id);
          ostravaLastGoodGps.set(v.id, { lat: v.lat, lng: v.lng, at: nowMs, fixAt });
          return v;
        }
        prev.at = nowMs; // keep comparing against last accepted GPS
        return { ...v, lat: prev.lat, lng: prev.lng, latitude: prev.lat, longitude: prev.lng, bearing: null, heading: null, gpsHeld: true };
      }
      ostravaPendingJump.delete(v.id);
      ostravaLastGoodGps.set(v.id, { lat: v.lat, lng: v.lng, at: nowMs, fixAt });
      return v;
    });
  }

  // Data timestamp of an Ostrava backup = newest transmitter dt/tm
  // (dd.mm.yyyy + hh:mm:ss, local time; file mtime as fallback).
  function ostravaBackupTimestamp(transmitters: any[], filePath: string): number {
    let newest = 0;
    for (const t of transmitters) {
      const m = String(t?.dt || '').match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
      const tm = String(t?.tm || '').match(/^(\d{2}):(\d{2}):(\d{2})$/);
      if (!m || !tm) continue;
      const ts = new Date(+m[3], +m[2] - 1, +m[1], +tm[1], +tm[2], +tm[3]).getTime();
      if (ts > newest) newest = ts;
    }
    return newest || fileMtimeMs(filePath);
  }

  function ensureOstravaInitialVehicles(): any[] {
    if (ostravaVehiclesCache.data.length > 0) {
      return ostravaVehiclesCache.data;
    }
    const backupPath = path.join(process.cwd(), 'cache', 'ostrava_vehicles_backup.json');
    if (fs.existsSync(backupPath)) {
      try {
        const raw = fs.readFileSync(backupPath, 'utf8');
        const transmitters = JSON.parse(raw);
        if (Array.isArray(transmitters)) {
          const parsed = transmitters
            .map((t: any, idx: number) => parseMpvTransmitter(t, idx))
            .filter((v: any) => v && v.lat && v.lng && !isNaN(v.lat) && !isNaN(v.lng));
          if (parsed.length > 0) {
            const ts = ostravaBackupTimestamp(transmitters, backupPath);
            // Seed the GPS guard so the first live refresh is compared
            // against the backup positions, not accepted blindly.
            for (const v of parsed) ostravaLastGoodGps.set(v.id, { lat: v.lat, lng: v.lng, at: ts });
            ostravaVehiclesCache = { data: parsed, timestamp: ts };
            return parsed;
          }
        }
      } catch (e) {
        console.warn('[Ostrava] Error reading initial vehicle backup:', e);
      }
    }
    return [];
  }

  function identifyOstravaModel(
    vehicleType: string,
    sideNum: string,
    lineId: string,
    carrier: string
  ): string {
    const clean = String(sideNum || '').replace(/[^0-9]/g, '');
    const num = parseInt(clean, 10);
    const lineNum = parseInt(lineId, 10);

    if (vehicleType === 'tram' || (lineNum >= 1 && lineNum <= 19)) {
      if (num >= 1501 && num <= 1540) return 'Stadler Tango NF2 (nOVA)';
      if (num >= 1751 && num <= 1788) return 'Škoda 39T ForCity Smart';
      if (num >= 1311 && num <= 1399) return 'Pragoimex Vario LF';
      if (num >= 1401 && num <= 1450) return 'Pragoimex Vario LF2';
      if (num >= 1601 && num <= 1650) return 'Pragoimex Vario LF3 / LF3/2';
      if (num >= 1251 && num <= 1260) return 'Inekon 01 Trio';
      if (num >= 1500 && num < 1515) return 'Tatra KT8D5.RN1';
      if (num >= 900 && num <= 1199) return 'Tatra T3R.P / T3R.EV';
      return 'Stadler Tango NF2';
    }

    if (vehicleType === 'trolleybus' || (lineNum >= 101 && lineNum <= 113)) {
      if (num >= 3701 && num <= 3740) return 'Škoda 26Tr Solaris (12M)';
      if (num >= 3801 && num <= 3830) return 'Škoda 27Tr Solaris (18M przegubowy)';
      if (num >= 3741 && num <= 3760) return 'Škoda 36Tr T\'City (bateryjny)';
      if (num >= 3951 && num <= 3965) return 'SOR TNS 12 (bateryjny)';
      if (num >= 3300 && num <= 3330) return 'Škoda 21Tr';
      return 'Škoda 26Tr Solaris';
    }

    if (vehicleType === 'skm' || vehicleType === 'train' || carrier.includes('dráhy') || carrier.includes('RegioJet')) {
      if (carrier.includes('RegioJet')) return 'Siemens Vectron / Bombardier Traxx';
      return 'ČD RegioPanter (seria 650/640) / CityElefant (seria 471)';
    }

    // Buses
    const isDpo = carrier.includes('DPO') || carrier.includes('Dopravní podnik Ostrava');
    if (isDpo) {
      if (num >= 7850 && num <= 7950) return 'Solaris Urbino 18 IV CNG';
      if (num >= 7150 && num <= 7250) return 'Solaris Urbino 12 IV CNG';
      if (num >= 5000 && num <= 5050) return 'Solaris Urbino 12 Electric / Wodorowy';
      if (num >= 4501 && num <= 4530) return 'Solaris Urbino 10.5 IV';
      if (num >= 4101 && num <= 4160) return 'SOR NS 12 CNG / NB 12';
      if (num >= 6001 && num <= 6025) return 'Rošero First FCLLI (minibus)';
      if (num >= 7000 && num <= 7149) return 'Solaris Urbino 12 III / IV';
      return 'Solaris Urbino 12 CNG';
    }

    return 'Iveco Crossway LE / SOR CN 12';
  }

  function parseMpvTransmitter(t: any, idx: number): any | null {
    if (!t) return null;
    const lat = typeof t.x === 'number' ? t.x : parseFloat(t.x);
    const lng = typeof t.y === 'number' ? t.y : parseFloat(t.y);
    if (!lat || !lng || isNaN(lat) || isNaN(lng)) return null;

    const cn = String(t.cn || '');
    const parts = cn.split('|');

    const internalLineId = parts[0] || '';
    const lineId = parts[1] ? parts[1].trim() : (internalLineId || String(t.c || ''));
    const brigade = parts[2] ? parts[2].trim() : '';
    const lastStop = parts[3] ? parts[3].trim() : '';
    const nextStop = parts[5] ? parts[5].trim() : '';
    const origin = parts[8] ? parts[8].trim() : '';
    const destination = parts[9] ? parts[9].trim() : 'N/A';

    const rawSide = parts[11] ? parts[11].trim() : '';
    let sideNumber = '';
    if (rawSide) {
      if (/^Ev\.\s*č\./i.test(rawSide)) {
        sideNumber = rawSide.replace(/^Ev\.\s*č\.\s*/i, '').trim();
      } else {
        sideNumber = rawSide;
      }
    }
    if (!sideNumber) {
      sideNumber = `${lineId}_${brigade || idx}`;
    }

    const ico = String(t.ico || '');
    let bearing: number | null = null;
    const isStanding = ico.includes('stoji') || ico.includes('stop');
    const degMatch = ico.match(/a_(\d+)\.png/i) || ico.match(/_(\d+)\.png/i) || ico.match(/(\d{1,3})\.png/i);
    if (degMatch && !isStanding) {
      // MPVnet icon angle uses the mathematical convention (0 = east,
      // counter-clockwise, 30-degree steps) — convert to a compass bearing.
      // Verified live 2026-12-25 against direction to the next stop:
      // median error 23 deg for 90-angle vs 103 deg for the raw angle.
      bearing = ((90 - parseInt(degMatch[1], 10)) % 360 + 360) % 360;
    }

    let delayMinutes = 0;
    let delaySeconds = 0;
    if (typeof t.dm === 'number') {
      delayMinutes = t.dm;
      delaySeconds = delayMinutes * 60;
    } else if (typeof t.dm === 'string') {
      const minMatch = t.dm.match(/(\d+)\s*min/);
      const secMatch = t.dm.match(/(\d+)\s*s/);
      const isLate = t.dm.includes('z');
      const isEarly = t.dm.includes('p');
      const m = minMatch ? parseInt(minMatch[1], 10) : 0;
      const s = secMatch ? parseInt(secMatch[1], 10) : 0;
      let totalSec = m * 60 + s;
      if (isEarly) totalSec = -totalSec;
      delaySeconds = totalSec;
      delayMinutes = Math.round(totalSec / 60);
    }

    let statusState: 'przed_czasem' | 'punktualny' | 'opozniony' | 'przerwa' = 'punktualny';
    if (delayMinutes >= 3) statusState = 'opozniony';
    else if (delayMinutes <= -2) statusState = 'przed_czasem';

    const rawCarrier = String(t.cr || '').trim();
    let carrier = rawCarrier || 'Dopravní podnik Ostrava a.s. (DPO)';
    if (rawCarrier === 'DPO') {
      carrier = 'Dopravní podnik Ostrava a.s. (DPO)';
    } else if (rawCarrier === 'MDPO') {
      carrier = 'Městský dopravní podnik Opava (MDPO)';
    }

    const lineNum = parseInt(lineId, 10);
    let vehicleType: 'tram' | 'bus' | 'trolleybus' | 'skm' = 'bus';
    if (t.cat === 1 || carrier.includes('České dráhy') || carrier.includes('RegioJet')) {
      vehicleType = 'skm';
    } else if (!isNaN(lineNum) && lineNum >= 1 && lineNum <= 19) {
      vehicleType = 'tram';
    } else if (!isNaN(lineNum) && lineNum >= 101 && lineNum <= 113) {
      vehicleType = 'trolleybus';
    } else {
      vehicleType = 'bus';
    }

    let apiModel = '';
    for (let i = 11; i < parts.length; i++) {
      const p = parts[i]?.trim();
      if (p && p.length > 3 && !p.startsWith('Ev.') && !p.startsWith('ev.') && !p.startsWith('Ev.č') && !p.startsWith('ev.č') && !/^\d+$/.test(p)) {
        const lp = p.toLowerCase();
        if (
          lp.includes('solaris') || 
          lp.includes('stadler') || 
          lp.includes('vario') || 
          lp.includes('tatra') || 
          lp.includes('škoda') || 
          lp.includes('sor') || 
          lp.includes('iveco') || 
          lp.includes('karosa') || 
          lp.includes('dekstra') || 
          lp.includes('rošero') ||
          lp.includes('man') ||
          lp.includes('mercedes') ||
          lp.includes('scania') ||
          lp.includes('volvo') ||
          lp.includes('evobus') ||
          lp.includes('astra')
        ) {
          apiModel = p;
          break;
        }
      }
    }

    const model = apiModel || identifyOstravaModel(vehicleType, sideNumber, lineId, carrier);
    const speed = isStanding ? 0 : (typeof t.speed === 'number' ? t.speed : 24);
    const id = `OST_${sideNumber || `${lineId}_${brigade}` || idx}`;

    let wheelchairRamp = true;
    let airConditioning = true;
    let hasUsb = true;

    if (vehicleType === 'tram') {
      const num = parseInt(sideNumber, 10);
      if (!isNaN(num)) {
        if (num >= 900 && num <= 1199) {
          wheelchairRamp = false;
          airConditioning = false;
          hasUsb = false;
        }
      }
    } else if (vehicleType === 'bus') {
      const num = parseInt(sideNumber, 10);
      if (!isNaN(num)) {
        if (num < 7000) {
          if (!carrier.includes('DPO')) {
            hasUsb = false;
          }
        }
      }
    }

    return {
      id,
      lineId,
      line: lineId,
      routeId: lineId,
      tripId: `${lineId}_${brigade}_${rawSide || idx}`,
      type: vehicleType === 'trolleybus' ? 'bus' : vehicleType,
      vehicleType,
      model,
      sideNumber,
      brigade,
      brygada: brigade,
      speed,
      delay: delaySeconds,
      delayMinutes,
      delaySeconds,
      direction: destination,
      headsign: destination,
      destination,
      origin,
      bearing,
      heading: bearing,
      lat,
      lng,
      latitude: lat,
      longitude: lng,
      carrier,
      operator: carrier,
      statusState,
      wheelchairRamp,
      airConditioning,
      hasUsb,
      transportBicycles: vehicleType === 'skm',
      cityName: 'Ostrawa',
      regionId: 'ostrava',
      regionName: 'Morawsko-Śląski (ODIS)',
      companyCode: 'DPO',
      organizerCode: 'ODIS',
      isNoCourse: false,
      isOffline: false,
      sourceQuality: 'gps',
      // MPVnet icon flags: velkyrozptyl = large GPS scatter,
      // malozprav = few messages, dlouhycas = stale fix.
      gpsQuality: ico.includes('velkyrozptyl') ? 'low' : (ico.includes('malozprav') || ico.includes('dlouhycas')) ? 'stale' : 'gps',
      pathIndex: 0,
      movingForward: true,
      lastStopName: lastStop || null,
      nextStopName: nextStop || null,
      updatedAt: t.dt && t.tm ? `${t.dt} ${t.tm}` : new Date().toISOString()
    };
  }

  async function ensureOstravaStops(): Promise<any[]> {
    const now = Date.now();
    if (ostravaStopsCache.list.length > 0 && (now - ostravaStopsCache.timestamp) < 3600000) {
      return ostravaStopsCache.list;
    }

    const cacheFilePath = staticPath('ostrava_stops.json');
    if (fs.existsSync(cacheFilePath)) {
      try {
        const raw = fs.readFileSync(cacheFilePath, 'utf8');
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) {
          const map: Record<string, any> = {};
          list.forEach(s => { map[s.id] = s; });
          ostravaStopsCache = { data: map, list, timestamp: now };
          return list;
        }
      } catch (e) {
        console.warn('[Ostrava] Error loading local stops cache:', e);
      }
    }

    try {
      const res = await fetch('https://mpvnet.cz/odis/map/mapData', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://mpvnet.cz/odis/map',
          'Origin': 'https://mpvnet.cz'
        },
        body: JSON.stringify({
          w: 16.7,
          s: 49.4,
          e: 18.84,
          n: 50.45,
          zoom: 14,
          showStops: true,
          mapFilterId: null
        }),
        signal: AbortSignal.timeout(6000)
      });

      if (res.ok) {
        const data: any = await res.json();
        const rawStops = data.stops || [];
        const stopsMap: Record<string, any> = {};
        const stopsList: any[] = [];

        for (const s of rawStops) {
          if (!s.x || !s.y || !s.n) continue;
          const sId = 'ost_' + (s.sn || s.c || s.n.replace(/[^a-zA-Z0-9]/g, '_'));
          const stopObj = {
            id: sId,
            stopId: sId,
            name: s.n,
            stopName: s.n,
            lat: s.x,
            lng: s.y,
            stopCode: String(s.sn || s.c || ''),
            zone: String(s.tc || '77'),
            zoneId: String(s.tc || '77'),
            cityName: 'Ostrawa',
            companyId: 88,
            companyCode: 'DPO',
            organizerCode: 'ODIS',
            passingLines: []
          };
          if (!stopsMap[sId]) {
            stopsMap[sId] = stopObj;
            stopsList.push(stopObj);
          }
        }

        if (stopsList.length > 0) {
          ostravaStopsCache = { data: stopsMap, list: stopsList, timestamp: now };
          try {
            fs.writeFileSync(cacheFilePath, JSON.stringify(stopsList, null, 2), 'utf8');
          } catch (_) {}
          return stopsList;
        }
      }
    } catch (err) {
      console.warn('[Ostrava] Error fetching remote stops:', err);
    }

    return ostravaStopsCache.list;
  }

  async function ensureOstravaRoutes(): Promise<any[]> {
    const now = Date.now();
    if (ostravaRoutesCache.list.length > 0 && (now - ostravaRoutesCache.timestamp) < 3600000) {
      return ostravaRoutesCache.list;
    }

    const cacheFilePath = staticPath('ostrava_routes.json');
    if (fs.existsSync(cacheFilePath)) {
      try {
        const raw = fs.readFileSync(cacheFilePath, 'utf8');
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) {
          ostravaRoutesCache = { list, timestamp: now };
          return list;
        }
      } catch (e) {
        console.warn('[Ostrava] Error loading local routes cache:', e);
      }
    }

    // Default built-in lines fallback
    const fallbackLines = [
      { id: '1', name: '1', type: 'tram', color: '#1e3a8a', title: 'Hlavní nádraží – Dubina' },
      { id: '2', name: '2', type: 'tram', color: '#047857', title: 'Výškovice – Hlavní nádraží' },
      { id: '3', name: '3', type: 'tram', color: '#b91c1c', title: 'Dubina – Poruba, Vřesinská' },
      { id: '4', name: '4', type: 'tram', color: '#c026d3', title: 'Hranečník – Martinov' },
      { id: '5', name: '5', type: 'tram', color: '#ea580c', title: 'VŠB-TUO – Budišovice, Zátiší' },
      { id: '7', name: '7', type: 'tram', color: '#4f46e5', title: 'Poruba, Vřesinská – Výškovice' },
      { id: '8', name: '8', type: 'tram', color: '#dc2626', title: 'Hlavní nádraží – Poruba, Vřesinská' },
      { id: '11', name: '11', type: 'tram', color: '#15803d', title: 'Poruba, vozovna – Zábřeh' },
      { id: '12', name: '12', type: 'tram', color: '#7c3aed', title: 'Hranečník – Dubina' },
      { id: '14', name: '14', type: 'tram', color: '#db2777', title: 'Mor. Ostrava, Plynárny – Hranečník' },
      { id: '15', name: '15', type: 'tram', color: '#ca8a04', title: 'Výškovice – Dubina' },
      { id: '17', name: '17', type: 'tram', color: '#0891b2', title: 'Poruba, vozovna – Dubina' },
      { id: '18', name: '18', type: 'tram', color: '#4338ca', title: 'Hlavní nádraží – Dubina' },
      { id: '19', name: '19', type: 'tram', color: '#be123c', title: 'Martinov – Dubina' },
      { id: '101', name: '101', type: 'trolleybus', color: '#0284c7', title: 'Hlavní nádraží – Hranečník' },
      { id: '102', name: '102', type: 'trolleybus', color: '#7c3aed', title: 'Hlavní nádraží – Strmá' },
      { id: '103', name: '103', type: 'trolleybus', color: '#059669', title: 'Vozovna trolejbusů – Náměstí Republiky' },
      { id: '104', name: '104', type: 'trolleybus', color: '#d97706', title: 'Michálkovice – Náměstí Republiky' },
      { id: '105', name: '105', type: 'trolleybus', color: '#e11d48', title: 'Karolina U Lávky – Koblov' },
      { id: '106', name: '106', type: 'trolleybus', color: '#2563eb', title: 'Důl Heřmanice – Hlavní nádraží' },
      { id: '107', name: '107', type: 'trolleybus', color: '#9333ea', title: 'Strmá – Hulváky' },
      { id: '108', name: '108', type: 'trolleybus', color: '#06b6d4', title: 'Hlavní nádraží – Sídliště Fifejdy' },
      { id: '111', name: '111', type: 'trolleybus', color: '#f59e0b', title: 'Hlavní nádraží – Michálkovice' },
      { id: '112', name: '112', type: 'trolleybus', color: '#6366f1', title: 'Hlavní nádraží – Hulváky' },
      { id: '113', name: '113', type: 'trolleybus', color: '#ec4899', title: 'Koblov – Most M. Sýkory' },
      { id: '20', name: '20', type: 'bus', color: '#0080b7', title: 'Svinov, nádraží – Poruba, Studentská' },
      { id: '21', name: '21', type: 'bus', color: '#d97706', title: 'Hranečník – Vratimov, Horní Datyně' },
      { id: '24', name: '24', type: 'bus', color: '#16a34a', title: 'Mariánské Hory – Důl Jan Šverma' },
      { id: '31', name: '31', type: 'bus', color: '#0284c7', title: 'Výškovice – Nová huť již. brána' },
      { id: '37', name: '37', type: 'bus', color: '#9333ea', title: 'Náměstí Republiky – Poruba, Studentská' },
      { id: '40', name: '40', type: 'bus', color: '#dc2626', title: 'Poruba, Alšovo nám. – Poruba, Opavská' },
      { id: '41', name: '41', type: 'bus', color: '#2563eb', title: 'Vratimov, Kartonážka – Výškovice' },
      { id: '48', name: '48', type: 'bus', color: '#059669', title: 'Kotva – Hrabová, PZ jih' },
      { id: '54', name: '54', type: 'bus', color: '#ca8a04', title: 'Vozovna trolejbusů – Poruba' },
      { id: '61', name: '61', type: 'bus', color: '#db2777', title: 'Hranečník – Výškovice' }
    ];

    ostravaRoutesCache = { list: fallbackLines, timestamp: now };
    return fallbackLines;
  }

  // API Route: Ostrava Live Vehicles
  // Contract: gps:true. Cached/backup data carries cached/stale/dataAgeSeconds;
  // data older than BACKUP_MAX_AGE_MS is NOT served as live (empty list + stale:true).
  app.get('/api/ostrava/vehicles', async (req, res) => {
    const respondFallback = (notice?: string) => {
      const list = ostravaVehiclesCache.data.length > 0 ? ostravaVehiclesCache.data : ensureOstravaInitialVehicles();
      const age = dataAgeFields(ostravaVehiclesCache.timestamp, true);
      if (age.stale || list.length === 0) {
        return res.json({
          success: true, gps: true, noGps: false, ...age, cached: true,
          count: 0, vehicles: [],
          message: 'Ostrava live feed unavailable and backup is older than 10 minutes; not serving stale positions.',
          ...(notice ? { notice } : {})
        });
      }
      return res.json({
        success: true, gps: true, noGps: false, ...age,
        count: list.length, vehicles: list,
        ...(notice ? { notice } : {})
      });
    };
    // Stale-while-revalidate (MPVnet round-trip is ~0.7-1.3 s): answer
    // from cache immediately, refresh in the background, deduped.
    const age = Date.now() - ostravaVehiclesCache.timestamp;
    if (ostravaVehiclesCache.data.length > 0 && age < BACKUP_MAX_AGE_MS) {
      if (age > 3500) void refreshOstravaVehicles().catch(() => {});
      return res.json({
        success: true, gps: true, noGps: false,
        ...dataAgeFields(ostravaVehiclesCache.timestamp, true),
        count: ostravaVehiclesCache.data.length,
        vehicles: ostravaVehiclesCache.data
      });
    }
    try {
      await refreshOstravaVehicles();
      if (ostravaVehiclesCache.data.length > 0 && Date.now() - ostravaVehiclesCache.timestamp < BACKUP_MAX_AGE_MS) {
        return res.json({
          success: true, gps: true, noGps: false, cached: false, stale: false,
          dataAgeMs: 0, dataAgeSeconds: 0,
          count: ostravaVehiclesCache.data.length,
          vehicles: ostravaVehiclesCache.data
        });
      }
      return respondFallback();
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError' || err?.message?.includes('timeout') || err?.message?.includes('aborted');
      if (!isTimeout) {
        console.warn('[Ostrava] Live vehicles fetch notice:', err?.message || err);
      }
      return respondFallback(isTimeout ? 'Upstream MPVnet timed out' : undefined);
    }
  });

  let ostravaVehiclesInFlight: Promise<void> | null = null;
  function refreshOstravaVehicles(): Promise<void> {
    if (ostravaVehiclesInFlight) return ostravaVehiclesInFlight;
    ostravaVehiclesInFlight = (async (): Promise<void> => {
      const response = await fetch('https://mpvnet.cz/odis/map/mapData', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://mpvnet.cz/odis/map',
          'Origin': 'https://mpvnet.cz'
        },
        body: JSON.stringify({
          w: 16.7,
          s: 49.4,
          e: 18.84,
          n: 50.45,
          zoom: 13,
          showStops: false,
          mapFilterId: null
        }),
        signal: AbortSignal.timeout(10000)
      });

      if (response.ok) {
        const json: any = await response.json();
        const transmitters = Array.isArray(json?.transmitters) ? json.transmitters : [];

        const parsedVehicles = guardOstravaGps(transmitters
          .map((t: any, idx: number) => parseMpvTransmitter(t, idx))
          .filter((v: any) => v && v.lat && v.lng && !isNaN(v.lat) && !isNaN(v.lng)), Date.now());

        if (parsedVehicles.length > 0) {
          ostravaVehiclesCache = { data: parsedVehicles, timestamp: Date.now() };

          // Save background backup for offline resilience
          const backupPath = path.join(process.cwd(), 'cache', 'ostrava_vehicles_backup.json');
          try {
            fs.writeFile(backupPath, JSON.stringify(transmitters, null, 2), () => {});
          } catch (_) {}
        }
      }
    })().finally(() => { ostravaVehiclesInFlight = null; });
    return ostravaVehiclesInFlight;
  }

  // API Route: Ostrava Stops (Cached 1h)
  app.get('/api/ostrava/stops', async (req, res) => {
    try {
      const list = await ensureOstravaStops();
      res.json({
        success: true,
        count: list.length,
        stops: list,
        stopsMap: ostravaStopsCache.data
      });
    } catch (err: any) {
      console.error('[Ostrava] Error fetching stops:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Ostrava Routes (Cached 1h)
  app.get('/api/ostrava/routes', async (req, res) => {
    try {
      const routes = await ensureOstravaRoutes();
      res.json({
        success: true,
        count: routes.length,
        routes
      });
    } catch (err: any) {
      console.error('[Ostrava] Error fetching routes:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Ostrava Route Shape (Dynamic geometry lookup with bidirectional matching and caching)
  app.get('/api/ostrava/route-shape', async (req, res) => {
    try {
      const rawLineId = String(req.query.lineId || '').trim();
      const lineId = rawLineId.replace(/^OSTRAVA_/i, '').replace(/^OST_/i, '').trim();
      if (!lineId) {
        return res.status(400).json({ success: false, message: 'Missing lineId parameter' });
      }

      const destinationParam = String(req.query.destination || req.query.headsign || req.query.direction || '').trim();
      const directionId = String(req.query.directionId || '').trim();

      const normalizeCzech = (str: string): string => {
        const clean = String(str || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/\b(ostrava|opava|havirov|karvina|trinec|frydek|mistek|orlova)\b/gi, ' ')
          .replace(/[^a-z0-9]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        return clean || String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();
      };

      const normTarget = normalizeCzech(destinationParam);
      const cacheKey = `${lineId.toUpperCase()}_DIR${directionId || 'auto'}_${normTarget || 'all'}`;
      const now = Date.now();
      if (ostravaShapesCache.has(cacheKey)) {
        const cached = ostravaShapesCache.get(cacheKey)!;
        if (now - cached.timestamp < 3600000) {
          return res.json(cached.data);
        }
      }

      // Helper to fetch MPVnet route page
      const fetchMpvRouteData = async (dirNum: number, candidateCats: number[]): Promise<{ path: [number, number][]; stops: any[]; firstStop: string; lastStop: string } | null> => {
        for (const cat of candidateCats) {
          const url = `https://mpvnet.cz/odis/map/Route?mode=0,0,${cat},0,${lineId},${dirNum},0`;
          try {
            const fetchRes = await fetch(url, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
              },
              signal: AbortSignal.timeout(6000)
            }).catch(() => null);

            if (fetchRes && fetchRes.ok) {
              const html = await fetchRes.text().catch(() => '');
              const match = html.match(/let jsonData = JSON\.parse\(\x27([\s\S]*?)\x27\);/);
              if (match) {
                const json = JSON.parse(match[1]);
                const routeStops = json.routeStops || [];
                if (routeStops.length > 0) {
                  const path: [number, number][] = routeStops.map((s: any) => [s.x, s.y]);
                  const stops = routeStops.map((s: any) => ({
                    id: 'ost_' + (s.sn || s.c || s.n.replace(/[^a-zA-Z0-9]/g, '_')),
                    stopId: 'ost_' + (s.sn || s.c || s.n.replace(/[^a-zA-Z0-9]/g, '_')),
                    name: s.n,
                    stopName: s.n,
                    lat: s.x,
                    lng: s.y,
                    stopCode: String(s.sn || s.c || ''),
                    zoneId: String(s.tc || '77'),
                    cityName: 'Ostrawa'
                  }));
                  return {
                    path,
                    stops,
                    firstStop: stops[0]?.name || '',
                    lastStop: stops[stops.length - 1]?.name || ''
                  };
                }
              }
            }
          } catch (_) {}
        }
        return null;
      };

      const lineNum = parseInt(lineId, 10);
      const isTram = !isNaN(lineNum) && lineNum <= 19;
      const isTrolley = !isNaN(lineNum) && lineNum >= 101 && lineNum <= 113;
      const candidateCats = (isTram || isTrolley) ? [3, 0] : [3, 0, 1, 2];

      const [dir1, dir2] = await Promise.all([
        fetchMpvRouteData(1, candidateCats),
        fetchMpvRouteData(2, candidateCats)
      ]);

      let chosenDir = dir1 || dir2;
      let shouldReverse = false;

      if (dir1 && dir2) {
        if (directionId === '2') {
          chosenDir = dir2;
        } else if (directionId === '1') {
          chosenDir = dir1;
        } else if (normTarget) {
          const d1Last = normalizeCzech(dir1.lastStop);
          const d2Last = normalizeCzech(dir2.lastStop);
          const d1First = normalizeCzech(dir1.firstStop);
          const d2First = normalizeCzech(dir2.firstStop);

          // If destination matches end of direction 2 (e.g. Hranečník) -> pick dir2
          if (d2Last && (d2Last.includes(normTarget) || normTarget.includes(d2Last))) {
            chosenDir = dir2;
          } else if (d1Last && (d1Last.includes(normTarget) || normTarget.includes(d1Last))) {
            chosenDir = dir1;
          } else if (d1First && (d1First.includes(normTarget) || normTarget.includes(d1First))) {
            chosenDir = dir2;
          } else if (d2First && (d2First.includes(normTarget) || normTarget.includes(d2First))) {
            chosenDir = dir1;
          }
        }
      }

      // Check if chosen direction terminates at beginning instead of end (needs direction reversal)
      if (chosenDir && normTarget) {
        const dLast = normalizeCzech(chosenDir.lastStop);
        const dFirst = normalizeCzech(chosenDir.firstStop);
        if (dFirst && !dLast.includes(normTarget) && (dFirst.includes(normTarget) || normTarget.includes(dFirst))) {
          shouldReverse = true;
        }
      }

      if (chosenDir && Array.isArray(chosenDir.path) && chosenDir.path.length > 0) {
        const stops = shouldReverse ? chosenDir.stops.slice().reverse() : chosenDir.stops;
        // mpvnet nie ma geometrii trasy (tylko przystanki) — linię
        // prowadzi OSRM ulicami/torami przez przystanki kursu.
        const osrmPath = await osrmRoutePath(
          `ostrava:${lineId}:${stops[0]?.name}->${stops[stops.length - 1]?.name}`, stops);
        const path = osrmPath ?? (shouldReverse ? chosenDir.path.slice().reverse() : chosenDir.path);
        const responseObj = {
          success: true,
          lineId,
          shapeId: `OST_SHAPE_${lineId}_${directionId || (shouldReverse ? '2' : '1')}`,
          pointCount: path.length,
          path,
          stops,
          origin: stops[0]?.name || '',
          destination: stops[stops.length - 1]?.name || '',
          cityName: 'Ostrawa'
        };

        ostravaShapesCache.set(cacheKey, { data: responseObj, timestamp: now });
        return res.json(responseObj);
      }

      // Check if line exists in local route cache
      const routes = await ensureOstravaRoutes();
      const matchedRoute = routes.find(r => String(r.name || r.id).toLowerCase() === lineId.toLowerCase());

      if (matchedRoute && Array.isArray(matchedRoute.path) && matchedRoute.path.length > 0) {
        let routePath = matchedRoute.path;
        let routeStops = matchedRoute.stops || [];
        if (normTarget && routeStops.length > 0) {
          const firstSt = normalizeCzech(routeStops[0]?.name || '');
          const lastSt = normalizeCzech(routeStops[routeStops.length - 1]?.name || '');
          if (firstSt && (firstSt.includes(normTarget) || normTarget.includes(firstSt)) && !lastSt.includes(normTarget)) {
            routePath = routePath.slice().reverse();
            routeStops = routeStops.slice().reverse();
          }
        }

        const responseObj = {
          success: true,
          lineId,
          shapeId: `OST_SHAPE_${lineId}`,
          pointCount: routePath.length,
          path: routePath,
          stops: routeStops,
          origin: routeStops[0]?.name || '',
          destination: routeStops[routeStops.length - 1]?.name || '',
          cityName: 'Ostrawa'
        };
        ostravaShapesCache.set(cacheKey, { data: responseObj, timestamp: now });
        return res.json(responseObj);
      }

      // Fallback response with known stops
      const allStops = await ensureOstravaStops();
      const sampleStops = allStops.slice(0, 15);
      const fallbackPath = sampleStops.map(s => [s.lat, s.lng]);
      const fallbackObj = {
        success: true,
        lineId,
        shapeId: `OST_SHAPE_${lineId}`,
        pointCount: fallbackPath.length,
        path: fallbackPath,
        stops: sampleStops,
        cityName: 'Ostrawa'
      };

      res.json(fallbackObj);
    } catch (err: any) {
      console.warn('[Ostrava] Route shape fallback notice:', err?.message || err);
      res.json({ success: true, lineId: req.query.lineId, path: [], stops: [], cityName: 'Ostrawa' });
    }
  });

  // API Route: Ostrava Live & Timetable Departures from CIS Code
  app.get('/api/ostrava/departures', async (req, res) => {
    try {
      const rawCode = String(req.query.stopCode || req.query.stopId || '').trim();
      const stopCode = rawCode.replace(/^ost_/i, '').trim();
      if (!stopCode) {
        return res.status(400).json({ success: false, message: 'Missing stopCode' });
      }

      const departures: any[] = [];
      // MPVnet domyślnie zwraca tylko 15 najbliższych odjazdów (4 linie na
      // przystanku z 10 liniami); pocet=50 to max upstreamu — pełna lista.
      const resp = await fetch(`https://mpvnet.cz/odis/x/${stopCode}?pocet=50`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://mpvnet.cz/odis/map'
        },
        signal: AbortSignal.timeout(8000)
      }).catch(() => null);

      if (resp && resp.ok) {
        const xmlText = await resp.text();
        const tagRegex = /<o\s+([^>]+?)\s*\/?>/gi;
        let tagMatch;

        while ((tagMatch = tagRegex.exec(xmlText)) !== null) {
          const attributesStr = tagMatch[1];
          const getAttr = (name: string): string => {
            const r = new RegExp(`${name}=(?:"([^"]*)"|'([^']*)')`, 'i');
            const m = attributesStr.match(r);
            return m ? (m[1] || m[2] || '') : '';
          };

          const lin = getAttr('lin');
          const alias = getAttr('alias') || lin;
          const spoj = getAttr('spoj');
          const smer = getAttr('smer');
          const odj = getAttr('odj');
          const zpozStr = getAttr('zpoz');
          const sled = getAttr('sled') === 'true';
          const np = getAttr('np') === 'true';

          if (!lin || !odj) continue;

          let departureTime = '';
          if (odj.includes('T')) {
            const timePart = odj.split('T')[1];
            departureTime = timePart.substring(0, 5);
          } else if (odj.includes(':')) {
            departureTime = odj.substring(0, 5);
          }

          const delayMin = parseInt(zpozStr, 10) || 0;
          const delaySec = delayMin * 60;

          let estimatedTime = odj;
          if (delayMin > 0) {
            try {
              const schedDate = new Date(odj);
              const estDate = new Date(schedDate.getTime() + delayMin * 60 * 1000);
              estimatedTime = estDate.toISOString();
            } catch (_) {}
          }

          departures.push({
            routeShortName: alias || lin,
            lineId: lin,
            theoreticalTime: odj,
            estimatedTime: estimatedTime,
            departureTime: departureTime,
            time: departureTime,
            headsign: smer,
            destination: smer,
            delayInSeconds: delaySec,
            delayMinutes: delayMin,
            vehicleCode: '',
            tripId: `${lin}_${spoj}`,
            vehicleService: `${lin}-${spoj}`,
            companyId: 88,
            cityName: 'Ostrawa',
            hasGps: sled,
            isLowFloor: np
          });
        }
      }

      // Brak odjazdów z ODIS = uczciwa pusta lista (noc / przerwa
      // upstreamu). Wcześniej serwer wymyślał tu rozkład — usunięte.
      res.json({ success: true, departures });
    } catch (err: any) {
      console.warn('[Ostrava] Departures fallback notice:', err?.message || err);
      res.json({ success: true, departures: [] });
    }
  });

  // API Route: Ostrava Connection Timetable & Departures
  app.get('/api/ostrava/timetable', async (req, res) => {
    try {
      const num1 = String(req.query.num1 || req.query.line || '1');
      const num2 = String(req.query.num2 || req.query.brigade || '1');
      const cat = parseInt(String(req.query.cat || '3'), 10);

      const resp = await fetch('https://mpvnet.cz/odis/mapapi/timetable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://mpvnet.cz/odis/map',
          'Origin': 'https://mpvnet.cz'
        },
        body: JSON.stringify({ num1, num2, cat }),
        signal: AbortSignal.timeout(8000)
      }).catch(() => null);

      if (!resp || !resp.ok) {
        return res.json({ success: true, html: '', line: num1, brigade: num2, message: 'Timetable unavailable' });
      }

      const html = await resp.text();
      res.json({ success: true, html, line: num1, brigade: num2 });
    } catch (err: any) {
      console.warn('[Ostrava] Timetable fallback notice:', err?.message || err);
      res.json({ success: true, html: '', line: req.query.line, brigade: req.query.brigade });
    }
  });

  // ==========================================
  // VIENNA (WIENER LINIEN / DATA.GV.AT) TRANSIT SYSTEM
  // ==========================================
  let viennaStopsCache: { list: any[]; timestamp: number } = { list: [], timestamp: 0 };
  let viennaRoutesCache: { list: any[]; timestamp: number } = { list: [], timestamp: 0 };
  const viennaShapesCache = new Map<string, { data: any; timestamp: number }>();
  let viennaGtfsShapes: Record<string, any> | null = null;

  async function ensureViennaStops() {
    const now = Date.now();
    if (viennaStopsCache.list.length > 0 && (now - viennaStopsCache.timestamp) < 3600000) {
      return viennaStopsCache.list;
    }
    const stopsFile = staticPath('vienna_stops.json');
    if (fs.existsSync(stopsFile)) {
      try {
        const raw = await fs.promises.readFile(stopsFile, 'utf8');
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) {
          viennaStopsCache = { list, timestamp: now };
          return list;
        }
      } catch (err) {
        console.error('[Vienna] Failed to parse vienna_stops.json:', err);
      }
    }
    return [];
  }

  async function ensureViennaRoutes() {
    const now = Date.now();
    if (viennaRoutesCache.list.length > 0 && (now - viennaRoutesCache.timestamp) < 3600000) {
      return viennaRoutesCache.list;
    }
    const routesFile = staticPath('vienna_routes.json');
    if (fs.existsSync(routesFile)) {
      try {
        const raw = await fs.promises.readFile(routesFile, 'utf8');
        let list: any = null;
        try {
          list = JSON.parse(raw);
        } catch (parseErr) {
          // If the file was truncated mid-write, salvage valid array content
          for (let i = raw.length - 1; i >= 0; i--) {
            if (raw[i] === '}') {
              const candidate = raw.slice(0, i + 1) + '\n]';
              try {
                list = JSON.parse(candidate);
                break;
              } catch (_) {}
            }
          }
        }
        if (Array.isArray(list) && list.length > 0) {
          viennaRoutesCache = { list, timestamp: now };
          return list;
        }
      } catch (err) {
        console.warn('[Vienna] Warning checking vienna_routes.json:', err);
      }
    }
    return [];
  }

  // Wiener Linien publishes realtime departures, not vehicle GPS positions.
  // Never invent positions from countdowns. Contract for /api/vienna/vehicles:
  // empty list + gps:false/noGps:true; real departures at /api/vienna/departures.
  //
  // Upstream throttle: Wiener Linien asks for a minimum 15 s polling interval.
  // Identical monitor queries are served from cache for 15 s and concurrent
  // identical queries share one in-flight upstream request.
  const VIENNA_MIN_POLL_MS = 15000;
  const viennaMonitorCache = new Map<string, { data: any; timestamp: number }>();
  const viennaMonitorInFlight = new Map<string, Promise<{ data: any; cached: boolean; timestamp: number }>>();

  async function fetchViennaMonitor(url: string): Promise<{ data: any; cached: boolean; timestamp: number }> {
    const hit = viennaMonitorCache.get(url);
    if (hit && Date.now() - hit.timestamp < VIENNA_MIN_POLL_MS) {
      return { data: hit.data, cached: true, timestamp: hit.timestamp };
    }
    const inFlight = viennaMonitorInFlight.get(url);
    if (inFlight) return inFlight;
    const promise = (async () => {
      try {
        const resp = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; Albatrosova/1.0)',
            'Accept': 'application/json'
          },
          signal: AbortSignal.timeout(6000)
        });
        if (!resp.ok) throw new Error(`Wiener Linien HTTP ${resp.status}`);
        const data = await resp.json();
        const entry = { data, timestamp: Date.now() };
        viennaMonitorCache.set(url, entry);
        return { data, cached: false, timestamp: entry.timestamp };
      } catch (err) {
        const staleHit = viennaMonitorCache.get(url);
        if (staleHit) return { data: staleHit.data, cached: true, timestamp: staleHit.timestamp };
        throw err;
      } finally {
        viennaMonitorInFlight.delete(url);
      }
    })();
    viennaMonitorInFlight.set(url, promise);
    return promise;
  }

  // API Route: Vienna Vehicles — no GPS feed exists, see contract above.
  app.get('/api/vienna/vehicles', async (req, res) => {
    res.json({
      success: true,
      gps: false,
      noGps: true,
      count: 0,
      vehicles: [],
      cityName: 'Wiedeń',
      message: 'Wiener Linien does not publish live vehicle GPS positions. Use /api/vienna/departures?stopId=<id> for real realtime departures.'
    });
  });

  // API Route: Vienna Departures (Real-time departure board for stop)
  app.get('/api/vienna/departures', async (req, res) => {
    try {
      const stopId = String(req.query.stopId || '').trim();
      const rblParam = String(req.query.rbl || '').trim();
      const divaParam = String(req.query.diva || '').trim();
      const stopName = String(req.query.name || '').trim().toLowerCase();

      const stops = await ensureViennaStops();
      let matchedStop = stops.find((s: any) => 
        s.id === stopId || 
        s.rawId === stopId || 
        `wien_${s.rawId}` === stopId || 
        (s.diva && s.diva === divaParam) ||
        (s.rbl && s.rbl === rblParam)
      );

      if (!matchedStop && stopName) {
        matchedStop = stops.find((s: any) => s.name && s.name.toLowerCase() === stopName);
      }

      const rblsToQuery: string[] = [];
      if (rblParam) {
        rblParam.split(',').map(r => r.trim()).filter(Boolean).forEach(r => rblsToQuery.push(r));
      }
      if (matchedStop && Array.isArray(matchedStop.rbls)) {
        matchedStop.rbls.forEach((r: string) => {
          if (!rblsToQuery.includes(r)) rblsToQuery.push(r);
        });
      } else if (matchedStop && matchedStop.rbl && !rblsToQuery.includes(matchedStop.rbl)) {
        rblsToQuery.push(matchedStop.rbl);
      }

      let url = '';
      if (rblsToQuery.length > 0) {
        url = `https://www.wienerlinien.at/ogd_realtime/monitor?${rblsToQuery.map(r => `rbl=${encodeURIComponent(r)}`).join('&')}`;
      } else if (divaParam || matchedStop?.diva) {
        const diva = divaParam || matchedStop?.diva;
        url = `https://www.wienerlinien.at/ogd_realtime/monitor?diva=${encodeURIComponent(diva)}`;
      } else {
        return res.json({ success: true, departures: [], stop: matchedStop });
      }

      let monitor: { data: any; cached: boolean; timestamp: number };
      try {
        monitor = await fetchViennaMonitor(url);
      } catch (e: any) {
        return res.status(502).json({ success: false, gps: false, noGps: true, message: 'Wiener Linien API unavailable' });
      }
      const json = monitor.data;
      const monitors = json?.data?.monitors || [];
      const departures: any[] = [];

      monitors.forEach((m: any) => {
        const stopTitle = m.locationStop?.properties?.title || matchedStop?.name || 'Przystanek';
        m.lines?.forEach((l: any) => {
          const lineName = l.name;
          const towards = l.towards;
          const platform = l.platform || '';
          const isMetro = l.type === 'ptMetro' || ['U1', 'U2', 'U3', 'U4', 'U6'].includes(lineName);
          const isTram = l.type === 'ptTram' || ['D', 'O', '1', '2', '5', '9', '18', '25', '26', '30', '31', '33', '37', '38', '40', '41', '42', '43', '44', '46', '49', '52', '60', '62', '71'].includes(lineName);
          const type = isMetro ? 'metro' : isTram ? 'tram' : 'bus';

          l.departures?.departure?.forEach((dep: any) => {
            const countdown = dep.departureTime?.countdown;
            const timeReal = dep.departureTime?.timeReal;
            const timePlanned = dep.departureTime?.timePlanned;
            const vehicleTowards = dep.vehicle?.towards || towards || 'Kierunek';
            const direction = dep.vehicle?.direction || l.direction || 'H';

            let delayMinutes = 0;
            let delaySeconds = 0;
            if (timeReal && timePlanned) {
              const diffMs = new Date(timeReal).getTime() - new Date(timePlanned).getTime();
              delaySeconds = Math.round(diffMs / 1000);
              delayMinutes = Math.max(0, Math.round(diffMs / 60000));
            }

            const estimatedTime = timeReal ? (timeReal.length >= 16 ? timeReal.substring(11, 16) : timeReal) : (timePlanned ? timePlanned.substring(11, 16) : '');
            const theoreticalTime = timePlanned ? (timePlanned.length >= 16 ? timePlanned.substring(11, 16) : timePlanned) : estimatedTime;

            departures.push({
              line: lineName,
              lineId: lineName,
              routeShortName: lineName,
              headsign: vehicleTowards,
              destination: vehicleTowards,
              direction,
              platform,
              estimatedTime: estimatedTime ? `${estimatedTime}:00` : '',
              theoreticalTime: theoreticalTime ? `${theoreticalTime}:00` : '',
              countdown: countdown !== undefined ? countdown : 0,
              delay: delayMinutes,
              delayInMinutes: delayMinutes,
              delayInSeconds: delaySeconds,
              type,
              vehicleType: type,
              carrier: 'Wiener Linien',
              operator: 'Wiener Linien',
              barrierFree: dep.vehicle?.barrierFree ?? l.barrierFree ?? true,
              cooling: dep.vehicle?.cooling ?? true,
              foldingRamp: dep.vehicle?.foldingRamp ?? true,
              status: countdown === 0 ? 'Na przystanku' : `${countdown} min`,
              realtime: true,
              stopName: stopTitle
            });
          });
        });
      });

      departures.sort((a, b) => {
        const cA = a.countdown ?? 999;
        const cB = b.countdown ?? 999;
        return cA - cB;
      });

      res.json({
        success: true,
        gps: false,
        noGps: true,
        cached: monitor.cached,
        dataAgeSeconds: Math.max(0, Math.round((Date.now() - monitor.timestamp) / 1000)),
        count: departures.length,
        cityName: 'Wiedeń',
        stop: matchedStop,
        departures
      });
    } catch (err: any) {
      console.error('[Vienna] Error in departures endpoint:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Vienna Stops
  app.get('/api/vienna/stops', async (req, res) => {
    try {
      const list = await ensureViennaStops();
      res.json({
        success: true,
        count: list.length,
        cityName: 'Wiedeń',
        stops: list
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Vienna Routes
  app.get('/api/vienna/routes', async (req, res) => {
    try {
      const list = await ensureViennaRoutes();
      res.json({
        success: true,
        count: list.length,
        cityName: 'Wiedeń',
        routes: list
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Vienna Route Shape
  app.get('/api/vienna/route-shape', async (req, res) => {
    try {
      const lineId = String(req.query.lineId || '').trim();
      if (!lineId) {
        return res.status(400).json({ success: false, message: 'Missing lineId parameter' });
      }

      const direction = String(req.query.direction || '').trim().toLowerCase();
      const cacheKey = `${lineId.toUpperCase()}:${direction}`;
      const now = Date.now();
      if (viennaShapesCache.has(cacheKey)) {
        const cached = viennaShapesCache.get(cacheKey)!;
        if (now - cached.timestamp < 3600000) {
          return res.json(cached.data);
        }
      }

      // Prawdziwe shapes z GTFS Wiener Linien (cache/vienna_shapes.json,
      // scripts/build_gtfs_shapes.py) — osobno per kierunek, zamiast
      // starego vienna_routes.json z wymieszanymi kierunkami (zygzak).
      if (!viennaGtfsShapes) {
        try {
          viennaGtfsShapes = JSON.parse(fs.readFileSync(
            staticPath('vienna_shapes.json'), 'utf8'));
        } catch { viennaGtfsShapes = {}; }
      }
      const gtfs = viennaGtfsShapes[lineId]
        || viennaGtfsShapes[Object.keys(viennaGtfsShapes)
          .find(k => k.toLowerCase() === lineId.toLowerCase()) || ''];
      if (gtfs) {
        const dirs = [gtfs['0'], gtfs['1']].filter(Boolean);
        let chosen = dirs[0];
        if (direction && dirs.length > 1) {
          const score = (d: any) => {
            const h = String(d?.headsign || '').toLowerCase();
            return h === direction ? 2 : (h && (h.includes(direction) || direction.includes(h)) ? 1 : 0);
          };
          if (score(dirs[1]) > score(dirs[0])) chosen = dirs[1];
        }
        if (chosen?.path?.length >= 2) {
          const responseObj = {
            success: true,
            lineId,
            shapeId: `WIEN_SHAPE_${lineId}`,
            pointCount: chosen.path.length,
            path: chosen.path,
            stops: chosen.stops.map((s: any) => ({ ...s, cityName: 'Wiedeń' })),
            headsign: chosen.headsign,
            destination: chosen.headsign,
            cityName: 'Wiedeń'
          };
          viennaShapesCache.set(cacheKey, { data: responseObj, timestamp: now });
          return res.json(responseObj);
        }
      }

      const routes = await ensureViennaRoutes();
      const matchedRoute = routes.find(r => String(r.name || r.id).toLowerCase() === lineId.toLowerCase());

      if (matchedRoute && Array.isArray(matchedRoute.path) && matchedRoute.path.length > 0) {
        const responseObj = {
          success: true,
          lineId,
          shapeId: `WIEN_SHAPE_${lineId}`,
          pointCount: matchedRoute.path.length,
          path: matchedRoute.path,
          stops: matchedRoute.stops || [],
          cityName: 'Wiedeń'
        };
        viennaShapesCache.set(cacheKey, { data: responseObj, timestamp: now });
        return res.json(responseObj);
      }

      res.status(404).json({ success: false, message: `Route ${lineId} shape not found` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Route: Vienna Realtime Monitor proxy (Wiener Linien Realtime API, 15 s cache)
  app.get('/api/vienna/monitor', async (req, res) => {
    try {
      const rbl = String(req.query.rbl || req.query.stopId || '').trim();
      if (!rbl) {
        return res.status(400).json({ success: false, message: 'Missing rbl or stopId' });
      }
      const monitor = await fetchViennaMonitor(`https://www.wienerlinien.at/ogd_realtime/monitor?rbl=${encodeURIComponent(rbl)}`);
      res.json({
        success: true, gps: false, noGps: true, cached: monitor.cached,
        dataAgeSeconds: Math.max(0, Math.round((Date.now() - monitor.timestamp) / 1000)),
        data: monitor.data
      });
    } catch (err: any) {
      res.status(502).json({ success: false, gps: false, noGps: true, error: 'Wiener Linien API unavailable' });
    }
  });

  // ==========================================
  // BARCELONA (no API keys)
  // Renfe Rodalies: GTFS-RT JSON vehicle positions (discrete, at/near
  //   stations), filtered to the Catalonia bbox. sourceQuality 'gps'.
  // FGC: GTFS-RT vehicle positions (.pb via OpenDataSoft, two-step file
  //   lookup, ~120 s refresh), joined with static GTFS by trip_id.
  //   sourceQuality 'gps'.
  // AMB metropolitan buses: GTFS-RT TripUpdates only — position is
  //   ESTIMATED by interpolating between stops from predicted times,
  //   joined with static GTFS (stops/trips/stop_times). Never GPS.
  //   sourceQuality 'estimated'.
  // TMB city buses: no public GPS, but the CGIM (ATM/T-mobilitat) open
  //   data GTFS-RT TripUpdates feed publishes predicted times for ~500
  //   live TMB buses; joined with the ATM simplified static GTFS subset
  //   (cache/barcelona_tmb.json, built by scripts/build_barcelona_tmb.py)
  //   the position is ESTIMATED the same way as AMB. Never GPS.
  // TRAM (Trambaix/Trambesos): TRAM Open Data GTFS-RT TripUpdates +
  // ActiveVehicles work without auth, but carry no coordinates (the
  // documented VehiclePosition feed, Trambesos only, needs OAuth2
  // registration) — tram position is ESTIMATED between stops from
  // predicted times, joined with data/barcelona_tram.json.
  // TMB metro: no public realtime positions — deliberately NOT simulated.
  // Static GTFS zips are cached in cache/ and refreshed once a day.
  // ==========================================
  const BCN_BBOX = { minLat: 41.0, maxLat: 41.8, minLng: 1.6, maxLng: 2.6 };
  const BCN_STATIC_MAX_AGE_MS = 24 * 60 * 60 * 1000;
  const BCN_VEHICLES_CACHE_MS = 10000;
  const BCN_CGIM_URL = 'https://t-mobilitat.cat/opendata/trip_updates/json/user/token/open';
  const BCN_NOTE = 'Barcelona: Renfe Rodalies + FGC trains show reported positions (GPS); AMB/TMB buses and TRAM trams are estimated from GTFS-RT TripUpdates predictions (not GPS — TRAM VehiclePosition needs OAuth2 registration). TMB metro has no public realtime positions and is not shown.';

  type BcnRoute = { routeId: string; line: string; longName: string; type: string; color: string; agencyId: string };
  type BcnTrip = { routeId: string; headsign: string; directionId: string; shapeId: string };
  type BcnStop = { id: string; name: string; lat: number; lng: number };
  interface BcnStatic {
    loadedAt: number;
    ambRoutes: Map<string, BcnRoute>; ambTrips: Map<string, BcnTrip>;
    ambStops: Map<string, BcnStop>; ambAgencies: Map<string, string>;
    // tripId -> "seq:stopId:arrSec:depSec;..." in sequence order
    ambTripStops: Map<string, string>;
    ambShapes: Map<string, [number, number][]>;
    fgcRoutes: Map<string, BcnRoute>; fgcTrips: Map<string, BcnTrip>;
    fgcStops: Map<string, BcnStop>;
    fgcTripStops: Map<string, string>;
    fgcShapes: Map<string, [number, number][]>;
  }
  let bcnStatic: BcnStatic | null = null;
  let bcnStaticInFlight: Promise<BcnStatic | null> | null = null;
  let bcnVehiclesCache: { payload: any; timestamp: number } = { payload: null, timestamp: 0 };
  const bcnSourceCache: Record<string, { vehicles: any[]; timestamp: number }> = {
    renfe: { vehicles: [], timestamp: 0 },
    fgc: { vehicles: [], timestamp: 0 },
    amb: { vehicles: [], timestamp: 0 },
    tmb: { vehicles: [], timestamp: 0 },
    tram: { vehicles: [], timestamp: 0 }
  };
  // Last reported position per GPS vehicle, to derive bearing/speed between polls.
  const bcnPrevPositions = new Map<string, { lat: number; lng: number; ts: number; bearing: number | null }>();

  function bcnInBbox(lat: number, lng: number): boolean {
    return lat >= BCN_BBOX.minLat && lat <= BCN_BBOX.maxLat && lng >= BCN_BBOX.minLng && lng <= BCN_BBOX.maxLng;
  }
  function bcnBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const dy = lat2 - lat1;
    const dx = (lng2 - lng1) * Math.cos((lat1 * Math.PI) / 180);
    return Math.round(((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360);
  }
  // Bearing along a GTFS shape at the point closest to (lat,lng): direction
  // of the nearest shape segment, so the arrow follows the route geometry
  // instead of a straight line to the next stop. null when the vehicle is
  // too far from the shape for the segment direction to be credible.
  function shapeBearingAt(
    pathPts: [number, number][] | undefined | null, lat: number, lng: number
  ): number | null {
    if (!pathPts || pathPts.length < 2) return null;
    const cosLat = Math.cos((lat * Math.PI) / 180);
    let bestDist2 = Infinity;
    let bestBearing: number | null = null;
    for (let i = 0; i < pathPts.length - 1; i++) {
      const [aLat, aLng] = pathPts[i];
      const [bLat, bLng] = pathPts[i + 1];
      const segDy = bLat - aLat;
      const segDx = (bLng - aLng) * cosLat;
      const segLen2 = segDy * segDy + segDx * segDx;
      if (segLen2 === 0) continue;
      const t = Math.min(1, Math.max(0,
        (((lat - aLat) * segDy) + ((lng - aLng) * cosLat * segDx)) / segLen2));
      const pLat = aLat + segDy * t;
      const pLng = aLng + (bLng - aLng) * t;
      const dDy = (lat - pLat) * 111320;
      const dDx = (lng - pLng) * 111320 * cosLat;
      const dist2 = dDy * dDy + dDx * dDx;
      if (dist2 < bestDist2) {
        bestDist2 = dist2;
        bestBearing = Math.round(((Math.atan2(segDx, segDy) * 180) / Math.PI + 360) % 360);
      }
    }
    return bestDist2 <= 300 * 300 ? bestBearing : null;
  }
  function bcnDistanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const dy = (lat2 - lat1) * 111320;
    const dx = (lng2 - lng1) * 111320 * Math.cos((lat1 * Math.PI) / 180);
    return Math.hypot(dx, dy);
  }
  function bcnMotion(id: string, lat: number, lng: number, tsMs: number): { bearing: number | null; speed: number } {
    const prev = bcnPrevPositions.get(id);
    let bearing: number | null = prev?.bearing ?? null;
    let speed = 0;
    if (prev && tsMs > prev.ts) {
      const dist = bcnDistanceM(prev.lat, prev.lng, lat, lng);
      if (dist >= 40) {
        bearing = bcnBearing(prev.lat, prev.lng, lat, lng);
        speed = Math.min(160, Math.round((dist / ((tsMs - prev.ts) / 1000)) * 3.6));
      }
    }
    if (!prev || tsMs >= prev.ts) bcnPrevPositions.set(id, { lat, lng, ts: tsMs, bearing });
    return { bearing, speed };
  }
  function bcnStatusState(delayMin: number): string {
    if (delayMin >= 3) return 'opozniony';
    if (delayMin <= -2) return 'przed_czasem';
    return 'punktualny';
  }
  function bcnVehicle(base: Record<string, any>): any {
    return {
      brigade: '', brygada: '', delayMinutes: 0, delaySeconds: 0, speed: 0,
      bearing: null, direction: 'N/A', headsign: 'N/A', destination: 'N/A',
      statusState: 'punktualny', wheelchairRamp: false, airConditioning: false,
      hasUsb: false, transportBicycles: false, cityName: 'Barcelona',
      regionId: 'barcelona', isNoCourse: false, isOffline: false,
      pathIndex: 0, movingForward: true, lastStopName: null, nextStopName: null,
      updatedAt: new Date().toISOString(),
      ...base,
      latitude: base.lat, longitude: base.lng,
      heading: base.bearing ?? null,
      estimated: base.sourceQuality === 'estimated'
    };
  }

  // Minimal CSV parser (quoted fields may contain commas), header-driven.
  function bcnParseCsv(text: string): Record<string, string>[] {
    const rows: Record<string, string>[] = [];
    const lines = text.split('\n');
    if (lines.length === 0) return rows;
    const splitLine = (line: string): string[] => {
      const out: string[] = []; let cur = ''; let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
        else if (ch === ',' && !inQuotes) { out.push(cur); cur = ''; }
        else cur += ch;
      }
      out.push(cur);
      return out;
    };
    const header = splitLine(lines[0].trim()).map(h => h.trim());
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const fields = splitLine(line);
      const row: Record<string, string> = {};
      header.forEach((h, idx) => { row[h] = (fields[idx] ?? '').trim(); });
      rows.push(row);
    }
    return rows;
  }
  function bcnRouteType(routeType: string): string {
    switch (String(routeType)) {
      case '0': return 'tram';
      case '1': return 'metro';
      case '2': return 'train';
      case '7': return 'train'; // funicular / rack railway (FGC)
      default: return 'bus';
    }
  }
  function bcnColor(raw: string, fallback: string): string {
    const c = String(raw || '').trim().replace(/^#/, '');
    return /^[0-9a-fA-F]{6}$/.test(c) ? `#${c}` : fallback;
  }
  function bcnGtfsTimeToSec(t: string): number {
    const m = String(t || '').match(/^(\d+):(\d{2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10) : -1;
  }
  // Epoch ms of a GTFS service-day time (seconds may exceed 24h) in Europe/Madrid.
  function bcnServiceEpochMs(startDate: string, secOfDay: number): number | null {
    const m = String(startDate || '').match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m || secOfDay < 0) return null;
    const utcMidnight = Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    // Madrid offset on that date (CET/CEST) via Intl, no hardcoded DST rules.
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Madrid', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(new Date(utcMidnight + 12 * 3600 * 1000));
    const get = (t: string) => parseInt(parts.find(p => p.type === t)?.value || '0', 10);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    const offsetMs = asUtc - (utcMidnight + 12 * 3600 * 1000);
    return utcMidnight - offsetMs + secOfDay * 1000;
  }

  async function bcnFetch(url: string, timeoutMs = 15000): Promise<any> {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Albatrosova/1.0)', 'Accept': '*/*' },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${new URL(url).hostname}`);
    return res;
  }

  async function bcnLoadStaticZip(cacheFile: string, url: string): Promise<AdmZip> {
    // cache/ locally, /tmp on serverless (read-only FS elsewhere);
    // if even that fails, parse the downloaded zip from memory.
    const candidates = [path.join(process.cwd(), 'cache', cacheFile), path.join('/tmp', cacheFile)];
    let filePath = candidates.find(p => fs.existsSync(p)) || candidates[0];
    const age = Date.now() - fileMtimeMs(filePath);
    if (!fs.existsSync(filePath) || age > BCN_STATIC_MAX_AGE_MS) {
      const res = await bcnFetch(url, 60000).catch((err: any) => {
        if (fs.existsSync(filePath)) {
          console.warn(`[Barcelona] Static GTFS refresh failed for ${cacheFile}, using cached copy:`, err?.message);
          return null;
        }
        throw err;
      });
      if (res) {
        const buf = Buffer.from(await res.arrayBuffer());
        console.log(`[Barcelona] Downloaded static GTFS ${cacheFile} (${Math.round(buf.length / 1024)} KB)`);
        for (const target of candidates) {
          try {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(`${target}.tmp`, buf);
            fs.renameSync(`${target}.tmp`, target);
            filePath = target;
            break;
          } catch (_e) { /* try next location */ }
        }
        if (!fs.existsSync(filePath)) return new AdmZip(buf);
      }
    }
    return new AdmZip(filePath);
  }
  function bcnZipText(zip: AdmZip, name: string): string {
    const entry = zip.getEntry(name);
    return entry ? entry.getData().toString('utf8') : '';
  }
  // shapes.txt -> shapeId -> simplified [lat, lng][] (Douglas-Peucker,
  // tolerance in degrees; ~13 m, plenty for a route line on the map).
  function bcnParseShapes(zip: AdmZip): Map<string, [number, number][]> {
    const raw = new Map<string, [number, number, number][]>();
    for (const line of bcnZipText(zip, 'shapes.txt').split('\n').slice(1)) {
      if (!line.trim()) continue;
      const f = line.trim().split(',');
      if (f.length < 4) continue;
      const lat = parseFloat(f[1]); const lng = parseFloat(f[2]); const seq = parseInt(f[3], 10);
      if (isNaN(lat) || isNaN(lng) || isNaN(seq)) continue;
      const list = raw.get(f[0]);
      if (list) list.push([seq, lat, lng]); else raw.set(f[0], [[seq, lat, lng]]);
    }
    const shapes = new Map<string, [number, number][]>();
    for (const [shapeId, pts] of raw) {
      pts.sort((a, b) => a[0] - b[0]);
      const path = pts.map(([, lat, lng]) => [lat, lng] as [number, number]);
      shapes.set(shapeId, bcnSimplifyPath(path, 0.00002));
    }
    return shapes;
  }
  function bcnSimplifyPath(pts: [number, number][], tolerance: number): [number, number][] {
    if (pts.length <= 2) return pts;
    const keep = new Array<boolean>(pts.length).fill(false);
    keep[0] = true; keep[pts.length - 1] = true;
    const stack: [number, number][] = [[0, pts.length - 1]];
    while (stack.length > 0) {
      const [a, b] = stack.pop()!;
      const pa = pts[a]; const pb = pts[b];
      const dx = pb[1] - pa[1]; const dy = pb[0] - pa[0];
      const len = Math.hypot(dx, dy);
      let maxDist = 0; let maxIdx = -1;
      for (let i = a + 1; i < b; i++) {
        const p = pts[i];
        const dist = len === 0
          ? Math.hypot(p[1] - pa[1], p[0] - pa[0])
          : Math.abs(dy * p[1] - dx * p[0] + pb[1] * pa[0] - pb[0] * pa[1]) / len;
        if (dist > maxDist) { maxDist = dist; maxIdx = i; }
      }
      if (maxIdx > 0 && maxDist > tolerance) {
        keep[maxIdx] = true;
        stack.push([a, maxIdx], [maxIdx, b]);
      }
    }
    return pts.filter((_, i) => keep[i])
      .map(([lat, lng]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))] as [number, number]);
  }
  // Compact per-trip stop sequence from stop_times.txt:
  // tripId -> "seq:stopId:arrSec:depSec;..." in sequence order.
  // Column order differs between feeds, so read the header.
  function bcnParseTripStops(zip: AdmZip): Map<string, string> {
    const lines = bcnZipText(zip, 'stop_times.txt').split('\n');
    if (lines.length === 0) return new Map();
    const header = lines[0].trim().split(',').map(h => h.trim());
    const iTrip = header.indexOf('trip_id');
    const iArr = header.indexOf('arrival_time');
    const iDep = header.indexOf('departure_time');
    const iStop = header.indexOf('stop_id');
    const iSeq = header.indexOf('stop_sequence');
    const raw = new Map<string, string[]>();
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const f = line.split(',');
      const tripId = f[iTrip]; const stopId = f[iStop];
      if (!tripId || !stopId) continue;
      const entry = `${parseInt(f[iSeq], 10) || 0},${stopId},${bcnGtfsTimeToSec(f[iArr])},${bcnGtfsTimeToSec(f[iDep])}`;
      const list = raw.get(tripId);
      if (list) list.push(entry); else raw.set(tripId, [entry]);
    }
    const out = new Map<string, string>();
    for (const [tripId, list] of raw) {
      list.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      out.set(tripId, list.map(e => e.split(',').join(':')).join(';'));
    }
    return out;
  }

  async function loadBarcelonaStatic(): Promise<BcnStatic | null> {
    const [ambZip, fgcZip] = await Promise.all([
      bcnLoadStaticZip('barcelona_amb_gtfs.zip', 'https://www.ambmobilitat.cat/OpenData/google_transit.zip'),
      bcnLoadStaticZip('barcelona_fgc_gtfs.zip', 'https://www.fgc.cat/google/google_transit.zip')
    ]);
    const ambRoutes = new Map<string, BcnRoute>();
    for (const r of bcnParseCsv(bcnZipText(ambZip, 'routes.txt'))) {
      if (!r.route_id) continue;
      ambRoutes.set(r.route_id, {
        routeId: r.route_id, line: r.route_short_name || r.route_id,
        longName: r.route_long_name || '', type: bcnRouteType(r.route_type),
        color: bcnColor(r.route_color, '#f59e0b'), agencyId: r.agency_id || ''
      });
    }
    const ambAgencies = new Map<string, string>();
    for (const a of bcnParseCsv(bcnZipText(ambZip, 'agency.txt'))) {
      if (a.agency_id) ambAgencies.set(a.agency_id, a.agency_name || 'AMB');
    }
    const ambTrips = new Map<string, BcnTrip>();
    for (const t of bcnParseCsv(bcnZipText(ambZip, 'trips.txt'))) {
      if (t.trip_id) ambTrips.set(t.trip_id, { routeId: t.route_id, headsign: t.trip_headsign || '', directionId: t.direction_id || '0', shapeId: t.shape_id || '' });
    }
    const ambStops = new Map<string, BcnStop>();
    for (const s of bcnParseCsv(bcnZipText(ambZip, 'stops.txt'))) {
      const lat = parseFloat(s.stop_lat); const lng = parseFloat(s.stop_lon);
      if (s.stop_id && !isNaN(lat) && !isNaN(lng)) ambStops.set(s.stop_id, { id: s.stop_id, name: s.stop_name || s.stop_id, lat, lng });
    }
    // Compact per-trip stop sequence for AMB interpolation (stop_times is ~44 MB).
    const ambTripStops = bcnParseTripStops(ambZip);
    const ambShapes = bcnParseShapes(ambZip);
    const fgcRoutes = new Map<string, BcnRoute>();
    for (const r of bcnParseCsv(bcnZipText(fgcZip, 'routes.txt'))) {
      if (!r.route_id) continue;
      fgcRoutes.set(r.route_id, {
        routeId: r.route_id, line: r.route_short_name || r.route_id,
        longName: r.route_long_name || '', type: bcnRouteType(r.route_type),
        color: bcnColor(r.route_color, '#009444'), agencyId: ''
      });
    }
    const fgcTrips = new Map<string, BcnTrip>();
    for (const t of bcnParseCsv(bcnZipText(fgcZip, 'trips.txt'))) {
      if (t.trip_id) fgcTrips.set(t.trip_id, { routeId: t.route_id, headsign: t.trip_headsign || '', directionId: t.direction_id || '0', shapeId: t.shape_id || '' });
    }
    const fgcTripStops = bcnParseTripStops(fgcZip);
    const fgcShapes = bcnParseShapes(fgcZip);
    const fgcStops = new Map<string, BcnStop>();
    for (const s of bcnParseCsv(bcnZipText(fgcZip, 'stops.txt'))) {
      const lat = parseFloat(s.stop_lat); const lng = parseFloat(s.stop_lon);
      if (s.stop_id && !isNaN(lat) && !isNaN(lng) && s.location_type !== '1') {
        fgcStops.set(s.stop_id, { id: s.stop_id, name: s.stop_name || s.stop_id, lat, lng });
      }
    }
    console.log(`[Barcelona] Static GTFS loaded: AMB ${ambRoutes.size} routes/${ambStops.size} stops/${ambTrips.size} trips/${ambShapes.size} shapes, FGC ${fgcRoutes.size} routes/${fgcStops.size} stops/${fgcTrips.size} trips/${fgcShapes.size} shapes`);
    return { loadedAt: Date.now(), ambRoutes, ambTrips, ambStops, ambAgencies, ambTripStops, ambShapes, fgcRoutes, fgcTrips, fgcStops, fgcTripStops, fgcShapes };
  }

  // First load blocks; later daily refresh runs in the background.
  async function ensureBarcelonaStatic(): Promise<BcnStatic | null> {
    const stale = !bcnStatic || Date.now() - bcnStatic.loadedAt > BCN_STATIC_MAX_AGE_MS;
    if (!stale) return bcnStatic;
    if (!bcnStaticInFlight) {
      bcnStaticInFlight = loadBarcelonaStatic()
        .then(data => { if (data) bcnStatic = data; return bcnStatic; })
        .catch((err: any) => {
          console.warn('[Barcelona] Static GTFS load failed:', err?.message);
          return bcnStatic;
        })
        .finally(() => { bcnStaticInFlight = null; });
    }
    return bcnStatic ? bcnStatic : bcnStaticInFlight;
  }

  async function fetchBarcelonaRenfe(): Promise<any[]> {
    const [vpRes, tuRes] = await Promise.all([
      bcnFetch('https://gtfsrt.renfe.com/vehicle_positions.json', 6000),
      bcnFetch('https://gtfsrt.renfe.com/trip_updates.json', 6000).catch(() => null)
    ]);
    const vp: any = await vpRes.json();
    const nextByTrip = new Map<string, { stopId: string; time: number }>();
    if (tuRes) {
      try {
        const tu: any = await tuRes.json();
        for (const e of tu?.entity || []) {
          const tripId = e?.tripUpdate?.trip?.tripId;
          const first = (e?.tripUpdate?.stopTimeUpdate || [])[0];
          if (tripId && first?.stopId) {
            nextByTrip.set(String(tripId), { stopId: String(first.stopId), time: Number(first.arrival?.time || first.departure?.time || 0) });
          }
        }
      } catch (_e) { /* trip updates are optional enrichment */ }
    }
    const vehicles: any[] = [];
    for (const e of vp?.entity || []) {
      const v = e?.vehicle;
      const lat = Number(v?.position?.latitude); const lng = Number(v?.position?.longitude);
      if (!v || isNaN(lat) || isNaN(lng) || !bcnInBbox(lat, lng)) continue;
      const label = String(v.vehicle?.label || '');
      const tripId = String(v.trip?.tripId || '');
      const line = (label.split('-')[0] || tripId.match(/([A-Z]+\d*)$/)?.[1] || 'Rodalies').trim();
      const sideNumber = String(v.vehicle?.id || label.split('-')[1] || '');
      const tsMs = Number(v.timestamp || 0) * 1000 || Date.now();
      const id = `BCN_RENFE_${sideNumber || tripId}`;
      const motion = bcnMotion(id, lat, lng, tsMs);
      const next = nextByTrip.get(tripId);
      vehicles.push(bcnVehicle({
        id, lineId: line, line, routeId: line, tripId,
        type: 'train', vehicleType: 'train', model: 'Renfe Rodalies',
        sideNumber, speed: motion.speed, bearing: motion.bearing,
        lat, lng, carrier: 'Renfe Rodalies', operator: 'Renfe Rodalies',
        companyCode: 'RENFE', organizerCode: 'RENFE', customColor: '#7b2d8b',
        source: 'renfe', sourceQuality: 'gps',
        currentStatus: v.currentStatus || null,
        lastStopName: v.stopId ? String(v.stopId) : null,
        nextStopName: next?.stopId || (v.stopId ? String(v.stopId) : null),
        updatedAt: new Date(tsMs).toISOString()
      }));
    }
    return vehicles;
  }

  async function fetchBarcelonaFgc(staticData: BcnStatic | null): Promise<any[]> {
    // Two-step lookup: dataset records -> current .pb file URL -> GTFS-RT feed.
    const recordsRes = await bcnFetch('https://fgc.opendatasoft.com/api/explore/v2.1/catalog/datasets/vehicle-positions-gtfs_realtime/records?limit=1');
    const records: any = await recordsRes.json();
    const fileUrl = records?.results?.[0]?.file?.url;
    if (!fileUrl) throw new Error('FGC vehicle-positions file URL not found');
    const pbRes = await bcnFetch(String(fileUrl));
    const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(await pbRes.arrayBuffer()));
    const vehicles: any[] = [];
    for (const e of feed.entity || []) {
      const v: any = e.vehicle;
      const lat = Number(v?.position?.latitude); const lng = Number(v?.position?.longitude);
      if (!v || isNaN(lat) || isNaN(lng) || !bcnInBbox(lat, lng)) continue;
      const tripId = String(v.trip?.tripId || '');
      const trip = staticData?.fgcTrips.get(tripId);
      const route = trip ? staticData?.fgcRoutes.get(trip.routeId) : undefined;
      const line = route?.line || 'FGC';
      const sideNumber = String(v.vehicle?.id || '');
      const tsMs = Number(v.timestamp || feed.header?.timestamp || 0) * 1000 || Date.now();
      const id = `BCN_FGC_${sideNumber || tripId}`;
      const motion = bcnMotion(id, lat, lng, tsMs);
      const headsign = trip?.headsign || 'N/A';
      const nextStop = v.stopId ? staticData?.fgcStops.get(String(v.stopId)) : undefined;
      vehicles.push(bcnVehicle({
        id, lineId: line, line, routeId: trip?.routeId || line, tripId,
        type: route?.type || 'train', vehicleType: route?.type || 'train', model: 'FGC',
        sideNumber: '', speed: motion.speed, bearing: motion.bearing,
        direction: headsign, headsign, destination: headsign,
        lat, lng, carrier: 'FGC', operator: 'FGC',
        companyCode: 'FGC', organizerCode: 'FGC', customColor: route?.color || '#009444',
        source: 'fgc', sourceQuality: 'gps',
        currentStatus: v.currentStatus != null ? String(v.currentStatus) : null,
        nextStopName: nextStop?.name || (v.stopId ? String(v.stopId) : null),
        updatedAt: new Date(tsMs).toISOString()
      }));
    }
    return vehicles;
  }

  async function fetchBarcelonaAmb(staticData: BcnStatic | null): Promise<any[]> {
    if (!staticData) throw new Error('AMB static GTFS unavailable');
    const res = await bcnFetch('https://www.ambmobilitat.cat/transit/trips-updates/trips.bin');
    const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(await res.arrayBuffer()));
    const nowSec = Math.floor(Date.now() / 1000);
    const byVehicle = new Map<string, { tripId: string; first: number; last: number; start: number | null }[]>();
    for (const e of feed.entity || []) {
      const tu: any = e.tripUpdate;
      if (!tu?.trip?.tripId) continue;
      const trip = staticData.ambTrips.get(String(tu.trip.tripId));
      const route = trip ? staticData.ambRoutes.get(trip.routeId) : undefined;
      if (!trip || !route) continue;
      const times = (tu.stopTimeUpdate || [])
        .map((u: any) => Number(u.arrival?.time || u.departure?.time || 0))
        .filter((t: number) => t > 0);
      if (times.length === 0) continue;
      const key = `${route.agencyId}_${tu.vehicle?.label || tu.vehicle?.id || tu.trip.tripId}`;
      const startMs = bcnServiceEpochMs(String(tu.trip.startDate || ''), bcnGtfsTimeToSec(String(tu.trip.startTime || '')));
      const cand = { tripId: String(tu.trip.tripId), first: Math.min(...times), last: Math.max(...times), start: startMs === null ? null : Math.round(startMs / 1000) };
      const list = byVehicle.get(key);
      if (list) list.push(cand); else byVehicle.set(key, [cand]);
    }
    const chosenTrips = new Set<string>();
    for (const cands of byVehicle.values()) {
      const current = cands.filter(c => c.start !== null && c.start <= nowSec + 300 && c.last >= nowSec - 300);
      if (current.length > 0) {
        chosenTrips.add(current.sort((a, b) => (b.start || 0) - (a.start || 0))[0].tripId);
      } else {
        const soon = cands.filter(c => c.first - nowSec <= 900).sort((a, b) => a.first - b.first);
        if (soon.length > 0) chosenTrips.add(soon[0].tripId);
      }
    }
    const vehicles: any[] = [];
    for (const e of feed.entity || []) {
      const tu: any = e.tripUpdate;
      if (!tu?.trip?.tripId) continue;
      const tripId = String(tu.trip.tripId);
      if (!chosenTrips.has(tripId)) continue;
      const trip = staticData.ambTrips.get(tripId);
      const route = trip ? staticData.ambRoutes.get(trip.routeId) : undefined;
      if (!trip || !route) continue;
      let updates = (tu.stopTimeUpdate || [])
        .map((u: any) => ({
          stopId: String(u.stopId || ''),
          seq: typeof u.stopSequence === 'number' ? u.stopSequence : null,
          time: Number(u.arrival?.time || u.departure?.time || 0)
        }))
        .filter((u: any) => u.stopId && u.time > 0);
      if (updates.length === 0) continue;
      // Static stop sequence of this trip: "seq:stopId:arrSec:depSec;..."
      const seqStops = (staticData.ambTripStops.get(tripId) || '')
        .split(';').filter(Boolean)
        .map(s => { const [, stopId, arr, dep] = s.split(':'); return { stopId, arr: Number(arr), dep: Number(dep) }; });
      const seqIndexByStop = new Map<string, number>();
      seqStops.forEach((s, i) => { if (!seqIndexByStop.has(s.stopId)) seqIndexByStop.set(s.stopId, i); });
      // AMB feed quirk: the first stopTimeUpdate often points at a much
      // earlier stop than the coherent prediction chain that follows it
      // (verified live 2026-12-25). Drop that outlier entry.
      if (updates.length >= 3) {
        const i0 = seqIndexByStop.get(updates[0].stopId);
        const i1 = seqIndexByStop.get(updates[1].stopId);
        if (i0 !== undefined && i1 !== undefined && i1 - i0 > 2) updates = updates.slice(1);
      }
      updates = updates.sort((a: any, b: any) => a.time - b.time);

      // Segment bracketing "now": last predicted stop in the past -> next stop,
      // or (usual case) previous static stop -> first predicted stop.
      let fromStop: BcnStop | undefined;
      let toStop: BcnStop | undefined;
      let frac = 0;
      let segmentSec = 0;
      let delaySec = 0;
      const nextIdx = updates.findIndex((u: any) => u.time >= nowSec);
      const startDate = String(tu.trip.startDate || '');
      const scheduledDelay = (stopId: string, predictedSec: number): number => {
        const idx = seqIndexByStop.get(stopId);
        if (idx === undefined) return 0;
        const schedMs = bcnServiceEpochMs(startDate, seqStops[idx].arr);
        if (schedMs === null) return 0;
        const d = predictedSec - Math.round(schedMs / 1000);
        return Math.abs(d) <= 7200 ? d : 0;
      };
      if (nextIdx > 0) {
        const prev = updates[nextIdx - 1]; const next = updates[nextIdx];
        fromStop = staticData.ambStops.get(prev.stopId);
        toStop = staticData.ambStops.get(next.stopId);
        segmentSec = Math.max(1, next.time - prev.time);
        frac = Math.min(1, Math.max(0, (nowSec - prev.time) / segmentSec));
        delaySec = scheduledDelay(next.stopId, next.time);
      } else {
        const next = updates[0];
        toStop = staticData.ambStops.get(next.stopId);
        const idx = seqIndexByStop.get(next.stopId);
        const prevStatic = idx !== undefined && idx > 0 ? seqStops[idx - 1] : undefined;
        fromStop = prevStatic ? staticData.ambStops.get(prevStatic.stopId) : undefined;
        delaySec = scheduledDelay(next.stopId, next.time);
        if (fromStop && toStop && prevStatic && idx !== undefined) {
          const scheduledSegment = seqStops[idx].arr - prevStatic.dep;
          segmentSec = scheduledSegment > 0 ? scheduledSegment : 120;
          const remaining = next.time - nowSec;
          frac = Math.min(1, Math.max(0, 1 - remaining / segmentSec));
        } else if (toStop) {
          fromStop = toStop;
          frac = 0;
        }
      }
      if (!fromStop || !toStop) continue;
      const lat = fromStop.lat + (toStop.lat - fromStop.lat) * frac;
      const lng = fromStop.lng + (toStop.lng - fromStop.lng) * frac;
      if (!bcnInBbox(lat, lng)) continue;
      const distM = bcnDistanceM(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng);
      const speed = segmentSec > 0 && distM > 0 ? Math.min(90, Math.round((distM / segmentSec) * 3.6)) : 0;
      const delayMin = Math.round(delaySec / 60);
      const operator = staticData.ambAgencies.get(route.agencyId) || 'AMB';
      const sideNumber = String(tu.vehicle?.label || tu.vehicle?.id || '');
      vehicles.push(bcnVehicle({
        id: `BCN_AMB_${route.agencyId}_${sideNumber || tripId}`,
        lineId: route.line, line: route.line, routeId: route.routeId, tripId,
        type: 'bus', vehicleType: 'bus', model: 'AMB bus',
        sideNumber, speed, delayMinutes: delayMin, delaySeconds: delaySec,
        statusState: bcnStatusState(delayMin),
        direction: trip.headsign || 'N/A', headsign: trip.headsign || 'N/A', destination: trip.headsign || 'N/A',
        bearing: shapeBearingAt(staticData.ambShapes.get(trip.shapeId), lat, lng)
          ?? (distM > 20 ? bcnBearing(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng) : null),
        lat, lng, carrier: operator, operator,
        companyCode: 'AMB', organizerCode: 'AMB', customColor: route.color,
        source: 'amb', sourceQuality: 'estimated',
        lastStopName: fromStop.name, nextStopName: toStop.name,
        updatedAt: new Date(Number(feed.header?.timestamp || nowSec) * 1000).toISOString()
      }));
    }
    // Safety net: one marker per vehicle id.
    const seen = new Set<string>();
    return vehicles.filter(v => (seen.has(v.id) ? false : (seen.add(v.id), true)));
  }

  // ---- TMB city buses via CGIM (ATM/T-mobilitat) GTFS-RT TripUpdates ----
  // Static subset (routes/stops/patterns/trips/shapes) is prebuilt into
  // cache/barcelona_tmb.json by scripts/build_barcelona_tmb.py from the
  // ATM simplified GTFS; the full zip is far too big to parse in-process.
  interface BcnTmbStatic {
    generatedAt: number;
    routes: Map<string, { line: string; longName: string; color: string }>;
    stops: Map<string, BcnStop>;
    patterns: { routeId: string; directionId: string; stops: [number, string][]; shape: [number, number][] }[];
    // tripId -> pattern index, headsign, scheduled timepoints "seq:arrSec,..."
    trips: Map<string, { pattern: number; headsign: string; timepoints: Map<number, number> }>;
  }
  let bcnTmbStatic: BcnTmbStatic | null = null;
  let bcnTmbBuildInFlight = false;

  function loadBarcelonaTmbStatic(): BcnTmbStatic | null {
    try {
      const filePath = staticPath('barcelona_tmb.json');
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const stops = new Map<string, BcnStop>();
      for (const [id, v] of Object.entries<any>(data.stops || {})) {
        stops.set(id, { id, name: v[0], lat: v[1], lng: v[2] });
      }
      const trips = new Map<string, { pattern: number; headsign: string; timepoints: Map<number, number> }>();
      for (const [tripId, v] of Object.entries<any>(data.trips || {})) {
        const timepoints = new Map<number, number>();
        for (const pair of String(v[2] || '').split(',')) {
          if (!pair) continue;
          const [seq, sec] = pair.split(':');
          timepoints.set(Number(seq), Number(sec));
        }
        trips.set(tripId, { pattern: v[0], headsign: v[1] || '', timepoints });
      }
      bcnTmbStatic = {
        generatedAt: Number(data.generatedAt || 0) * 1000,
        routes: new Map(Object.entries(data.routes || {})),
        stops,
        patterns: data.patterns || [],
        trips
      };
      console.log(`[Barcelona] TMB static loaded: ${bcnTmbStatic.routes.size} routes/${bcnTmbStatic.stops.size} stops/${bcnTmbStatic.trips.size} trips (built ${new Date(bcnTmbStatic.generatedAt).toISOString()})`);
    } catch (err: any) {
      console.warn('[Barcelona] TMB static cache unreadable:', err?.message);
    }
    return bcnTmbStatic;
  }

  // Rebuild the TMB subset in the background when missing/stale (>24 h).
  // The python script downloads the ATM zip (~63 MB) and streams it;
  // the old cache keeps serving until the new one is ready.
  function ensureBarcelonaTmbStatic(): BcnTmbStatic | null {
    if (!bcnTmbStatic) loadBarcelonaTmbStatic();
    const stale = !bcnTmbStatic || Date.now() - bcnTmbStatic.generatedAt > BCN_STATIC_MAX_AGE_MS;
    if (stale && !bcnTmbBuildInFlight && !process.env.VERCEL
        && fs.existsSync(path.join(process.cwd(), 'scripts', 'build_barcelona_tmb.py'))) {
      bcnTmbBuildInFlight = true;
      const script = path.join(process.cwd(), 'scripts', 'build_barcelona_tmb.py');
      console.log('[Barcelona] Rebuilding TMB static cache in background...');
      execFile('python3', [script], { timeout: 10 * 60 * 1000 }, (err, stdout, stderr) => {
        bcnTmbBuildInFlight = false;
        if (stdout) console.log(String(stdout).trim());
        if (err) {
          console.warn('[Barcelona] TMB static rebuild failed:', err.message, String(stderr || '').slice(0, 300));
          return;
        }
        loadBarcelonaTmbStatic();
      });
    }
    return bcnTmbStatic;
  }

  // CGIM TripUpdates feed (~740 KB JSON, upstream takes ~10 s to answer,
  // refreshed about every minute) — cached and refreshed in the
  // background so the vehicles endpoint never waits on it.
  interface BcnCgimEntity {
    tripId: string; startDate: string;
    updates: { seq: number | null; stopId: string | null; time: number }[];
  }
  let bcnCgimCache: { entities: BcnCgimEntity[]; headerTs: number; fetchedAt: number } | null = null;
  let bcnCgimInFlight: Promise<BcnCgimEntity[]> | null = null;

  async function fetchBarcelonaCgim(): Promise<BcnCgimEntity[]> {
    const res = await bcnFetch(BCN_CGIM_URL, 30000);
    const data: any = await res.json();
    const entities: BcnCgimEntity[] = [];
    for (const e of data?.entity || []) {
      const tu = e?.trip_update;
      const tripId = String(tu?.trip?.trip_id || '');
      if (!tripId) continue;
      const updates = (tu.stop_time_update || [])
        .map((u: any) => ({
          seq: typeof u.stop_sequence === 'number' ? u.stop_sequence : null,
          stopId: u.stop_id ? String(u.stop_id) : null,
          time: Number(u.arrival?.time || u.departure?.time || 0)
        }))
        .filter((u: any) => u.time > 0)
        .sort((a: any, b: any) => a.time - b.time);
      if (updates.length === 0) continue;
      entities.push({ tripId, startDate: String(tu.trip.start_date || ''), updates });
    }
    bcnCgimCache = {
      entities,
      headerTs: Number(data?.header?.timestamp || 0),
      fetchedAt: Date.now()
    };
    return entities;
  }

  // Returns the cached feed, kicking a background refresh when older
  // than 60 s. Only the very first load is awaited.
  async function ensureBarcelonaCgim(): Promise<BcnCgimEntity[]> {
    const fresh = bcnCgimCache && Date.now() - bcnCgimCache.fetchedAt < 60000;
    if (!fresh && !bcnCgimInFlight) {
      bcnCgimInFlight = fetchBarcelonaCgim()
        .catch((err: any) => {
          console.warn('[Barcelona] CGIM TripUpdates fetch failed:', err?.message);
          if (!bcnCgimCache) throw err;
          return bcnCgimCache.entities;
        })
        .finally(() => { bcnCgimInFlight = null; });
    }
    if (bcnCgimCache) return bcnCgimCache.entities;
    return bcnCgimInFlight!;
  }

  // Delay (seconds) of a CGIM entity vs the static schedule at the first
  // predicted stop that is also a scheduled timepoint. null = unknown.
  function bcnCgimDelaySec(
    entity: BcnCgimEntity,
    timepoints: Map<number, number> | null
  ): number | null {
    if (!timepoints || timepoints.size === 0) return null;
    for (const u of entity.updates) {
      if (u.seq === null) continue;
      const schedSec = timepoints.get(u.seq);
      if (schedSec === undefined) continue;
      const schedMs = bcnServiceEpochMs(entity.startDate, schedSec);
      if (schedMs === null) return null;
      const delay = u.time - Math.round(schedMs / 1000);
      // Beyond ±30 min the timepoint match is not credible (e.g. a bus
      // waiting at the terminus for its next trip) — report unknown.
      return Math.abs(delay) <= 1800 ? delay : null;
    }
    return null;
  }

  async function fetchBarcelonaTmb(): Promise<any[]> {
    const tmb = ensureBarcelonaTmbStatic();
    if (!tmb) throw new Error('TMB static GTFS cache unavailable (building)');
    const entities = await ensureBarcelonaCgim();
    const nowSec = Math.floor(Date.now() / 1000);
    const vehicles: any[] = [];
    for (const entity of entities) {
      if (!entity.tripId.startsWith('TMB_')) continue;
      const trip = tmb.trips.get(entity.tripId);
      if (!trip) continue;
      const pattern = tmb.patterns[trip.pattern];
      const route = pattern ? tmb.routes.get(pattern.routeId) : undefined;
      if (!pattern || !route) continue;
      const first = entity.updates[0];
      const last = entity.updates[entity.updates.length - 1];
      // Only buses already running or departing within 5 minutes —
      // the feed also lists trips starting up to ~20 min ahead.
      if (first.time > nowSec + 300 || last.time < nowSec - 300) continue;
      const stopBySeq = new Map<number, BcnStop>();
      pattern.stops.forEach(([seq, stopId], i) => {
        const stop = tmb.stops.get(stopId);
        if (stop) stopBySeq.set(seq, stop);
        void i;
      });
      const updates = entity.updates.filter(u => u.seq !== null && stopBySeq.has(u.seq));
      if (updates.length === 0) continue;
      // Segment bracketing "now", same interpolation as AMB buses.
      let fromStop: BcnStop | undefined;
      let toStop: BcnStop | undefined;
      let frac = 0;
      let segmentSec = 0;
      const nextIdx = updates.findIndex(u => u.time >= nowSec);
      if (nextIdx > 0) {
        const prev = updates[nextIdx - 1]; const next = updates[nextIdx];
        fromStop = stopBySeq.get(prev.seq!);
        toStop = stopBySeq.get(next.seq!);
        segmentSec = Math.max(1, next.time - prev.time);
        frac = Math.min(1, Math.max(0, (nowSec - prev.time) / segmentSec));
      } else if (nextIdx === 0) {
        const next = updates[0];
        toStop = stopBySeq.get(next.seq!);
        const patIdx = pattern.stops.findIndex(([seq]) => seq === next.seq);
        const prevEntry = patIdx > 0 ? pattern.stops[patIdx - 1] : undefined;
        fromStop = prevEntry ? tmb.stops.get(prevEntry[1]) : undefined;
        if (fromStop && toStop) {
          // No scheduled segment time (most stops are not timepoints):
          // assume the bus covers the last segment in ~2 minutes.
          segmentSec = 120;
          frac = Math.min(1, Math.max(0, 1 - (next.time - nowSec) / segmentSec));
        } else if (toStop) {
          fromStop = toStop;
          frac = 0;
        }
      } else {
        // All predicted stops are in the past: bus is at/past the last one.
        const prev = updates[updates.length - 1];
        fromStop = stopBySeq.get(prev.seq!);
        toStop = fromStop;
        frac = 0;
      }
      if (!fromStop || !toStop) continue;
      const lat = fromStop.lat + (toStop.lat - fromStop.lat) * frac;
      const lng = fromStop.lng + (toStop.lng - fromStop.lng) * frac;
      if (!bcnInBbox(lat, lng)) continue;
      const distM = bcnDistanceM(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng);
      const speed = segmentSec > 0 && distM > 0 ? Math.min(90, Math.round((distM / segmentSec) * 3.6)) : 0;
      const delaySec = bcnCgimDelaySec(entity, trip.timepoints);
      const delayMin = delaySec === null ? 0 : Math.round(delaySec / 60);
      vehicles.push(bcnVehicle({
        id: `BCN_TMB_${entity.tripId}`,
        lineId: route.line, line: route.line, routeId: pattern.routeId, tripId: entity.tripId,
        type: 'bus', vehicleType: 'bus', model: 'TMB bus',
        sideNumber: '', speed, delayMinutes: delayMin, delaySeconds: delaySec ?? 0,
        statusState: bcnStatusState(delayMin),
        direction: trip.headsign || 'N/A', headsign: trip.headsign || 'N/A', destination: trip.headsign || 'N/A',
        bearing: shapeBearingAt(pattern.shape, lat, lng)
          ?? (distM > 20 ? bcnBearing(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng) : null),
        lat, lng, carrier: 'TMB', operator: 'TMB',
        companyCode: 'TMB', organizerCode: 'TMB', customColor: route.color,
        source: 'tmb', sourceQuality: 'estimated',
        lastStopName: fromStop.name, nextStopName: toStop.name,
        updatedAt: new Date((bcnCgimCache?.headerTs || nowSec) * 1000).toISOString()
      }));
    }
    const seen = new Set<string>();
    return vehicles.filter(v => (seen.has(v.id) ? false : (seen.add(v.id), true)));
  }


  // TRAM static subset (data/barcelona_tram.json, built by
  // scripts/build_barcelona_tram.py from the ATM static GTFS).
  interface BcnTramStatic {
    routes: Map<string, { line: string; longName: string; color: string }>;
    stops: Map<string, BcnStop>;
    patterns: { routeId: string; directionId: string; stops: [number, string][]; shape: [number, number][] }[];
  }
  let bcnTramStatic: BcnTramStatic | null = null;
  function ensureBarcelonaTramStatic(): BcnTramStatic | null {
    if (bcnTramStatic) return bcnTramStatic;
    try {
      const data = JSON.parse(fs.readFileSync(staticPath('barcelona_tram.json'), 'utf8'));
      const stops = new Map<string, BcnStop>();
      for (const [id, v] of Object.entries<any>(data.stops || {})) {
        stops.set(id, { id, name: v[0], lat: v[1], lng: v[2] });
      }
      bcnTramStatic = {
        routes: new Map(Object.entries(data.routes || {})),
        stops,
        patterns: data.patterns || []
      };
    } catch (err: any) {
      console.warn('[Barcelona] TRAM static cache unreadable:', err?.message);
    }
    return bcnTramStatic;
  }

  // TRAM GTFS-RT TripUpdates for both networks (1=Trambaix T1-T3,
  // 2=Trambesos T4-T6), cached 30 s. Entities carry predicted
  // arrival/departure per stop code, no coordinates.
  let bcnTramTuCache: { entities: { network: number; entity: any }[]; fetchedAt: number } | null = null;
  let bcnTramTuInFlight: Promise<{ network: number; entity: any }[]> | null = null;
  async function ensureBarcelonaTramTu(): Promise<{ network: number; entity: any }[]> {
    const fresh = bcnTramTuCache && Date.now() - bcnTramTuCache.fetchedAt < 30000;
    if (!fresh && !bcnTramTuInFlight) {
      bcnTramTuInFlight = (async () => {
        const out: { network: number; entity: any }[] = [];
        await Promise.all([1, 2].map(async (network) => {
          const res = await bcnFetch(`https://opendata.tram.cat/api/v1/gtfsrealtime?networkId=${network}`, 10000);
          const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
            new Uint8Array(await res.arrayBuffer()));
          for (const entity of feed.entity || []) {
            if (entity.tripUpdate?.trip?.routeId) out.push({ network, entity });
          }
        }));
        bcnTramTuCache = { entities: out, fetchedAt: Date.now() };
        return out;
      })()
        .catch((err: any) => {
          console.warn('[Barcelona] TRAM TripUpdates fetch failed:', err?.message);
          if (!bcnTramTuCache) throw err;
          return bcnTramTuCache.entities;
        })
        .finally(() => { bcnTramTuInFlight = null; });
    }
    if (bcnTramTuCache) return bcnTramTuCache.entities;
    return bcnTramTuInFlight!;
  }

  async function fetchBarcelonaTram(): Promise<any[]> {
    const tram = ensureBarcelonaTramStatic();
    if (!tram) throw new Error('TRAM static cache unavailable');
    const entities = await ensureBarcelonaTramTu();
    const nowSec = Math.floor(Date.now() / 1000);
    const vehicles: any[] = [];
    for (const { network, entity } of entities) {
      const tu = entity.tripUpdate;
      const routeNum = String(tu.trip.routeId || '').trim();
      const routeId = `${network === 1 ? 'TBX' : 'TBS'}_${routeNum}`;
      const route = tram.routes.get(routeId);
      if (!route) continue;
      const prefix = network === 1 ? 'TBX_' : 'TBS_';
      const updates = (tu.stopTimeUpdate || [])
        .map((u: any) => ({
          stop: tram.stops.get(prefix + String(u.stopId || '')),
          arr: Number(u.arrival?.time || 0),
          dep: Number(u.departure?.time || u.arrival?.time || 0)
        }))
        .filter((u: any) => u.stop && u.dep > 0)
        .sort((a: any, b: any) => a.dep - b.dep);
      if (updates.length === 0) continue;
      if (updates[0].dep > nowSec + 300 || updates[updates.length - 1].arr < nowSec - 300) continue;
      let fromStop = updates[0].stop;
      let toStop = updates[0].stop;
      let frac = 0;
      let segmentSec = 0;
      const nextIdx = updates.findIndex((u: any) => u.arr >= nowSec);
      if (nextIdx > 0) {
        const prev = updates[nextIdx - 1];
        const next = updates[nextIdx];
        fromStop = prev.stop; toStop = next.stop;
        segmentSec = Math.max(1, next.arr - prev.dep);
        frac = Math.min(1, Math.max(0, (nowSec - prev.dep) / segmentSec));
      } else if (nextIdx === -1) {
        fromStop = toStop = updates[updates.length - 1].stop;
      }
      const lat = fromStop.lat + (toStop.lat - fromStop.lat) * frac;
      const lng = fromStop.lng + (toStop.lng - fromStop.lng) * frac;
      if (!bcnInBbox(lat, lng)) continue;
      const pattern = tram.patterns.find(p => p.routeId === routeId);
      const distM = bcnDistanceM(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng);
      const headsign = updates[updates.length - 1].stop.name;
      vehicles.push(bcnVehicle({
        id: `BCN_TRAM_${entity.id || tu.trip.tripId}`,
        lineId: route.line, line: route.line, routeId, tripId: String(tu.trip.tripId || ''),
        type: 'tram', vehicleType: 'tram', model: 'TRAM Citadis',
        sideNumber: '', speed: segmentSec > 0 && distM > 0
          ? Math.min(70, Math.round((distM / segmentSec) * 3.6)) : 0,
        direction: headsign, headsign, destination: headsign,
        bearing: shapeBearingAt(pattern?.shape, lat, lng)
          ?? (distM > 20 ? bcnBearing(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng) : null),
        lat, lng, carrier: 'TRAM', operator: 'TRAM',
        companyCode: 'TRAM', organizerCode: 'TRAM', customColor: route.color,
        source: 'tram', sourceQuality: 'estimated',
        lastStopName: fromStop.name, nextStopName: toStop.name,
        updatedAt: new Date().toISOString()
      }));
    }
    const seen = new Set<string>();
    return vehicles.filter(v => (seen.has(v.id) ? false : (seen.add(v.id), true)));
  }

  // API: Barcelona Vehicles (Renfe + FGC GPS, AMB + TMB + TRAM estimated; partial
  // results on upstream errors, per-source status included).
  // Stale-while-revalidate + per-source deadline: Renfe
  // vehicle_positions currently hangs until its timeout (15 s), which
  // used to block the whole city on every cache expiry. Now each source
  // gets 5 s; a slower source keeps loading in the background and
  // updates its cache for the next refresh, while the endpoint answers
  // from the last payload immediately.
  const BCN_SOURCE_DEADLINE_MS = 7000;
  let bcnVehiclesInFlight: Promise<any> | null = null;
  function refreshBarcelonaVehicles(): Promise<any> {
    if (bcnVehiclesInFlight) return bcnVehiclesInFlight;
    bcnVehiclesInFlight = (async (): Promise<any> => {
      const now = Date.now();
      const staticData = await ensureBarcelonaStatic().catch(() => bcnStatic);
      const attempts: Record<string, Promise<any[]>> = {
        renfe: fetchBarcelonaRenfe(),
        fgc: fetchBarcelonaFgc(staticData),
        amb: fetchBarcelonaAmb(staticData),
        tmb: fetchBarcelonaTmb(),
        tram: fetchBarcelonaTram()
      };
      const sources: Record<string, any> = {};
      const allVehicles: any[] = [];
      let newestTs = 0;
      await Promise.all(Object.entries(attempts).map(async ([name, promise]) => {
        // The source promise always updates its cache when it lands,
        // even if it missed the deadline for this response.
        const tracked = promise.then((vehicles) => {
          bcnSourceCache[name] = { vehicles, timestamp: Date.now() };
          return vehicles;
        });
        tracked.catch(() => {});
        try {
          const vehicles = await Promise.race([
            tracked,
            new Promise<never>((_resolve, reject) =>
              setTimeout(() => reject(new Error(`source deadline ${BCN_SOURCE_DEADLINE_MS}ms`)), BCN_SOURCE_DEADLINE_MS))
          ]);
          sources[name] = { ok: true, count: vehicles.length, sourceQuality: name === 'renfe' || name === 'fgc' ? 'gps' : 'estimated', dataAgeSeconds: 0 };
          allVehicles.push(...vehicles);
          newestTs = Math.max(newestTs, bcnSourceCache[name].timestamp);
        } catch (err: any) {
          const cached = bcnSourceCache[name];
          const usable = cached.vehicles.length > 0 && Date.now() - cached.timestamp <= BACKUP_MAX_AGE_MS;
          console.warn(`[Barcelona] ${name} upstream failed/slow:`, err?.message);
          sources[name] = {
            ok: false, count: usable ? cached.vehicles.length : 0,
            sourceQuality: name === 'renfe' || name === 'fgc' ? 'gps' : 'estimated',
            cached: usable,
            dataAgeSeconds: cached.timestamp ? Math.round((Date.now() - cached.timestamp) / 1000) : null,
            error: String(err?.message || 'upstream error')
          };
          if (usable) {
            allVehicles.push(...cached.vehicles);
            newestTs = Math.max(newestTs, cached.timestamp);
          }
        }
      }));
      const gpsCount = allVehicles.filter(v => v.sourceQuality === 'gps').length;
      const estimatedCount = allVehicles.length - gpsCount;
      const payload = {
        success: true,
        gps: gpsCount > 0,
        partialGps: true,
        noGps: false,
        ...dataAgeFields(newestTs || now, false),
        cityName: 'Barcelona',
        count: allVehicles.length,
        gpsCount,
        estimatedCount,
        counts: { renfe: sources.renfe.count, fgc: sources.fgc.count, amb: sources.amb.count, tmb: sources.tmb.count, tram: sources.tram.count },
        sources,
        message: BCN_NOTE,
        vehicles: allVehicles
      };
      if (allVehicles.length === 0 && bcnVehiclesCache.payload && now - bcnVehiclesCache.timestamp <= BACKUP_MAX_AGE_MS) {
        return { ...bcnVehiclesCache.payload, ...dataAgeFields(bcnVehiclesCache.timestamp, true), sources };
      }
      bcnVehiclesCache = { payload, timestamp: Date.now() };
      return payload;
    })().finally(() => { bcnVehiclesInFlight = null; });
    return bcnVehiclesInFlight;
  }

  app.get('/api/barcelona/vehicles', async (req, res) => {
    const age = Date.now() - bcnVehiclesCache.timestamp;
    if (bcnVehiclesCache.payload && age < BACKUP_MAX_AGE_MS) {
      if (age > BCN_VEHICLES_CACHE_MS) void refreshBarcelonaVehicles().catch(() => {});
      return res.json({ ...bcnVehiclesCache.payload, ...dataAgeFields(bcnVehiclesCache.timestamp, true) });
    }
    const payload = await refreshBarcelonaVehicles();
    return res.json(payload);
  });

  // API: Barcelona Stops (TMB + AMB bus stops, FGC stations/platforms)
  app.get('/api/barcelona/stops', async (req, res) => {
    const staticData = await ensureBarcelonaStatic().catch(() => bcnStatic);
    const tmb = ensureBarcelonaTmbStatic();
    const stops: any[] = [];
    if (tmb) {
      for (const s of tmb.stops.values()) {
        if (bcnInBbox(s.lat, s.lng)) {
          stops.push({ id: `BCN_TMB_${s.id}`, rawId: s.id, name: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona', carrier: 'TMB', type: 'bus' });
        }
      }
    }
    if (staticData) {
      for (const s of staticData.ambStops.values()) {
        if (bcnInBbox(s.lat, s.lng)) {
          stops.push({ id: `BCN_AMB_${s.id}`, rawId: s.id, name: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona', carrier: 'AMB', type: 'bus' });
        }
      }
      for (const s of staticData.fgcStops.values()) {
        if (bcnInBbox(s.lat, s.lng)) {
          stops.push({ id: `BCN_FGC_${s.id}`, rawId: s.id, name: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona', carrier: 'FGC', type: 'train' });
        }
      }
    }
    const tram = ensureBarcelonaTramStatic();
    if (tram) {
      for (const s of tram.stops.values()) {
        if (bcnInBbox(s.lat, s.lng)) {
          stops.push({ id: `BCN_TRAM_${s.id}`, rawId: s.id, name: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona', carrier: 'TRAM', type: 'tram' });
        }
      }
    }
    return res.json({ success: true, count: stops.length, cityName: 'Barcelona', stops, message: BCN_NOTE });
  });

  // API: Barcelona Routes (TMB + AMB + FGC lines; Renfe Rodalies lines are live-only)
  app.get('/api/barcelona/routes', async (req, res) => {
    const staticData = await ensureBarcelonaStatic().catch(() => bcnStatic);
    const tmb = ensureBarcelonaTmbStatic();
    const routes: any[] = [];
    const seen = new Set<string>();
    const pushRoute = (line: string, longName: string, type: string, color: string, operator: string) => {
      if (seen.has(line)) return;
      seen.add(line);
      routes.push({
        id: line, lineId: line, name: line, title: longName || line,
        type, color, operator, cityName: 'Barcelona'
      });
    };
    if (tmb) for (const r of tmb.routes.values()) pushRoute(r.line, r.longName, 'bus', r.color, 'TMB');
    const tram = ensureBarcelonaTramStatic();
    if (tram) for (const r of tram.routes.values()) pushRoute(r.line, r.longName, 'tram', r.color, 'TRAM');
    if (staticData) {
      for (const r of staticData.fgcRoutes.values()) pushRoute(r.line, r.longName, r.type, r.color, 'FGC');
      for (const r of staticData.ambRoutes.values()) pushRoute(r.line, r.longName, r.type, r.color, staticData.ambAgencies.get(r.agencyId) || 'AMB');
    }
    return res.json({ success: true, count: routes.length, cityName: 'Barcelona', routes, message: BCN_NOTE });
  });

  // API: Barcelona Route Shape (TMB/AMB/FGC from static GTFS shapes +
  // trip stop sequence; Renfe Rodalies static GTFS is not loaded, so
  // Rodalies lines honestly return 404 = no geometry).
  app.get('/api/barcelona/route-shape', async (req, res) => {
    const lineId = String(req.query.lineId || '').trim();
    const tripId = String(req.query.tripId || '').trim();
    const direction = String(req.query.direction || req.query.destination || '').trim();
    if (!lineId && !tripId) {
      return res.status(400).json({ success: false, message: 'Missing lineId parameter' });
    }
    const staticData = await ensureBarcelonaStatic().catch(() => bcnStatic);
    const tmb = ensureBarcelonaTmbStatic();
    const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const wanted = norm(direction);
    const headsignMatches = (headsign: string) =>
      !wanted || norm(headsign).includes(wanted) || wanted.includes(norm(headsign));

    type RouteOut = { path: [number, number][]; stops: any[]; headsign: string; line: string };
    const tmbRoute = (patternIdx: number, headsign: string): RouteOut | null => {
      if (!tmb) return null;
      const pattern = tmb.patterns[patternIdx];
      const route = pattern ? tmb.routes.get(pattern.routeId) : undefined;
      if (!pattern || !route) return null;
      const stops = pattern.stops
        .map(([, stopId]) => tmb.stops.get(stopId))
        .filter((s): s is BcnStop => Boolean(s))
        .map(s => ({ id: `BCN_TMB_${s.id}`, stopId: `BCN_TMB_${s.id}`, name: s.name, stopName: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona' }));
      const path = pattern.shape.length >= 2 ? pattern.shape : stops.map(s => [s.lat, s.lng] as [number, number]);
      return { path, stops, headsign, line: route.line };
    };
    const staticRoute = (
      trip: BcnTrip, tripStops: Map<string, string>, stopsMap: Map<string, BcnStop>,
      shapes: Map<string, [number, number][]>, prefix: string, line: string
    ): RouteOut => {
      const stops = (tripStops.get(tripId) || '').split(';').filter(Boolean)
        .map(entry => stopsMap.get(entry.split(':')[1]))
        .filter((s): s is BcnStop => Boolean(s))
        .map(s => ({ id: `${prefix}${s.id}`, stopId: `${prefix}${s.id}`, name: s.name, stopName: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona' }));
      const shape = shapes.get(trip.shapeId);
      const path = shape && shape.length >= 2 ? shape : stops.map(s => [s.lat, s.lng] as [number, number]);
      return { path, stops, headsign: trip.headsign, line };
    };

    let out: RouteOut | null = null;
    // Exact trip first (vehicle click).
    if (tripId && tmb?.trips.has(tripId)) {
      const trip = tmb.trips.get(tripId)!;
      out = tmbRoute(trip.pattern, trip.headsign);
    } else if (tripId && staticData?.ambTrips.has(tripId)) {
      const trip = staticData.ambTrips.get(tripId)!;
      out = staticRoute(trip, staticData.ambTripStops, staticData.ambStops, staticData.ambShapes,
        'BCN_AMB_', staticData.ambRoutes.get(trip.routeId)?.line || lineId);
    } else if (tripId && staticData?.fgcTrips.has(tripId)) {
      const trip = staticData.fgcTrips.get(tripId)!;
      out = staticRoute(trip, staticData.fgcTripStops, staticData.fgcStops, staticData.fgcShapes,
        'BCN_FGC_', staticData.fgcRoutes.get(trip.routeId)?.line || lineId);
    }
    // Line + direction (line search / departures / schedules click).
    if (!out && lineId && tmb) {
      let fallback: RouteOut | null = null;
      for (const trip of tmb.trips.values()) {
        const pattern = tmb.patterns[trip.pattern];
        if (!pattern || tmb.routes.get(pattern.routeId)?.line !== lineId) continue;
        if (headsignMatches(trip.headsign)) { out = tmbRoute(trip.pattern, trip.headsign); break; }
        if (!fallback) fallback = tmbRoute(trip.pattern, trip.headsign);
      }
      out = out || fallback;
    }
    if (!out && lineId && staticData) {
      const findStatic = (
        trips: Map<string, BcnTrip>, routes: Map<string, BcnRoute>,
        tripStops: Map<string, string>, stopsMap: Map<string, BcnStop>,
        shapes: Map<string, [number, number][]>, prefix: string
      ): RouteOut | null => {
        let fallback: [string, BcnTrip] | null = null;
        for (const [tid, trip] of trips) {
          if (routes.get(trip.routeId)?.line !== lineId) continue;
          if (headsignMatches(trip.headsign)) { fallback = [tid, trip]; break; }
          if (!fallback) fallback = [tid, trip];
        }
        if (!fallback) return null;
        const [tid, trip] = fallback;
        const stops = (tripStops.get(tid) || '').split(';').filter(Boolean)
          .map(entry => stopsMap.get(entry.split(':')[1]))
          .filter((s): s is BcnStop => Boolean(s))
          .map(s => ({ id: `${prefix}${s.id}`, stopId: `${prefix}${s.id}`, name: s.name, stopName: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona' }));
        const shape = shapes.get(trip.shapeId);
        const path = shape && shape.length >= 2 ? shape : stops.map(s => [s.lat, s.lng] as [number, number]);
        return { path, stops, headsign: trip.headsign, line: lineId };
      };
      out = findStatic(staticData.ambTrips, staticData.ambRoutes, staticData.ambTripStops,
        staticData.ambStops, staticData.ambShapes, 'BCN_AMB_')
        || findStatic(staticData.fgcTrips, staticData.fgcRoutes, staticData.fgcTripStops,
          staticData.fgcStops, staticData.fgcShapes, 'BCN_FGC_');
    }
    if (!out && lineId) {
      const tram = ensureBarcelonaTramStatic();
      const pattern = tram?.patterns.find(p => tram.routes.get(p.routeId)?.line === lineId);
      if (tram && pattern) {
        const stops = pattern.stops
          .map(([, stopId]) => tram.stops.get(stopId))
          .filter((s): s is BcnStop => Boolean(s))
          .map(s => ({ id: `BCN_TRAM_${s.id}`, stopId: `BCN_TRAM_${s.id}`, name: s.name, stopName: s.name, lat: s.lat, lng: s.lng, cityName: 'Barcelona' }));
        const path = pattern.shape.length >= 2 ? pattern.shape
          : stops.map(s => [s.lat, s.lng] as [number, number]);
        out = { path, stops, headsign: stops[stops.length - 1]?.name || lineId, line: lineId };
      }
    }
    if (!out || out.path.length < 2) {
      return res.status(404).json({
        success: false,
        message: 'Brak geometrii trasy dla tej linii (Renfe Rodalies nie publikuje tu kształtów tras).'
      });
    }
    return res.json({
      success: true, cityName: 'Barcelona', lineId: out.line, line: out.line,
      headsign: out.headsign, destination: out.headsign,
      path: out.path, stops: out.stops
    });
  });

  // FGC TripUpdates (.pb via OpenDataSoft) cached for departures.
  let bcnFgcTuCache: { entities: any[]; fetchedAt: number } | null = null;
  let bcnFgcTuInFlight: Promise<any[]> | null = null;
  async function ensureBarcelonaFgcTu(): Promise<any[]> {
    const fresh = bcnFgcTuCache && Date.now() - bcnFgcTuCache.fetchedAt < 60000;
    if (!fresh && !bcnFgcTuInFlight) {
      bcnFgcTuInFlight = (async () => {
        const recordsRes = await bcnFetch('https://fgc.opendatasoft.com/api/explore/v2.1/catalog/datasets/trip-updates-gtfs_realtime/records?limit=1');
        const records: any = await recordsRes.json();
        const fileUrl = records?.results?.[0]?.file?.url;
        if (!fileUrl) throw new Error('FGC trip-updates file URL not found');
        const pbRes = await bcnFetch(String(fileUrl));
        const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(await pbRes.arrayBuffer()));
        const entities = (feed.entity || []).filter((e: any) => e.tripUpdate?.trip?.tripId);
        bcnFgcTuCache = { entities, fetchedAt: Date.now() };
        return entities;
      })()
        .catch((err: any) => {
          console.warn('[Barcelona] FGC TripUpdates fetch failed:', err?.message);
          if (!bcnFgcTuCache) throw err;
          return bcnFgcTuCache.entities;
        })
        .finally(() => { bcnFgcTuInFlight = null; });
    }
    if (bcnFgcTuCache) return bcnFgcTuCache.entities;
    return bcnFgcTuInFlight!;
  }

  // API: Barcelona Departures — predicted times from GTFS-RT TripUpdates
  // (TMB/AMB via CGIM feed, FGC via its own feed). Only trips the feeds
  // currently predict (next ~30 min) are listed; nothing is invented
  // from the timetable.
  app.get('/api/barcelona/departures', async (req, res) => {
    const stopId = String(req.query.stopId || '').trim();
    if (!stopId) return res.status(400).json({ success: false, message: 'Missing stopId' });
    const nowSec = Math.floor(Date.now() / 1000);
    const departures: any[] = [];
    const seenDep = new Set<string>();
    const pushDep = (line: string, headsign: string, time: number, delaySec: number | null, type: string, tripId: string) => {
      if (time < nowSec - 120 || time > nowSec + 2 * 3600) return;
      const key = `${line}|${headsign}|${time}`;
      if (seenDep.has(key)) return;
      seenDep.add(key);
      departures.push({
        line, lineId: line, routeShortName: line,
        headsign, destination: headsign, direction: headsign,
        time: new Intl.DateTimeFormat('pl-PL', {
          timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
        }).format(new Date(time * 1000)),
        minutesUntil: Math.max(0, Math.round((time - nowSec) / 60)),
        delayMinutes: delaySec === null ? null : Math.round(delaySec / 60),
        type, tripId, cityName: 'Barcelona'
      });
    };

    // Ten sam fizyczny przystanek występuje w statycznym GTFS dwa razy:
    // jako TMB (TMB_2.<kod>.<uid>) i jako AMB (kod z zerami, np. 001319).
    // Linie TMB obsługują przystanki „AMB” i odwrotnie, więc odjazdy
    // łączymy z obu źródeł — inaczej przystanek w centrum (kliknięta
    // kopia AMB) pokazywał „brak odjazdów” mimo kursujących autobusów TMB.
    const addTmb = async (rawIds: string[]) => {
      const tmb = ensureBarcelonaTmbStatic();
      if (!tmb) throw new Error('TMB static GTFS cache unavailable (building)');
      const seqByPattern = new Map<number, number>();
      tmb.patterns.forEach((pattern, idx) => {
        const entry = pattern.stops.find(([, sid]) => rawIds.includes(sid));
        if (entry) seqByPattern.set(idx, entry[0]);
      });
      if (seqByPattern.size === 0) return;
      const entities = await ensureBarcelonaCgim();
      for (const entity of entities) {
        if (!entity.tripId.startsWith('TMB_')) continue;
        const trip = tmb.trips.get(entity.tripId);
        if (!trip) continue;
        const seq = seqByPattern.get(trip.pattern);
        if (seq === undefined) continue;
        const update = entity.updates.find(u => u.seq === seq);
        if (!update) continue;
        const route = tmb.routes.get(tmb.patterns[trip.pattern].routeId);
        if (!route) continue;
        pushDep(route.line, trip.headsign, update.time,
          bcnCgimDelaySec(entity, trip.timepoints), 'bus', entity.tripId);
      }
    };

    const addAmb = async (rawId: string) => {
      const staticData = await ensureBarcelonaStatic().catch(() => bcnStatic);
      if (!staticData) throw new Error('AMB static GTFS unavailable');
      const entities = await ensureBarcelonaCgim();
      for (const entity of entities) {
        if (!entity.tripId.startsWith('AMB_')) continue;
        const tripId = entity.tripId.slice('AMB_'.length);
        const trip = staticData.ambTrips.get(tripId);
        const route = trip ? staticData.ambRoutes.get(trip.routeId) : undefined;
        if (!trip || !route) continue;
        const seqStops = (staticData.ambTripStops.get(tripId) || '').split(';').filter(Boolean)
          .map(s => { const [seq, sid, arr] = s.split(':'); return { seq: Number(seq), sid, arr: Number(arr) }; });
        const entry = seqStops.find(s => s.sid === rawId);
        if (!entry) continue;
        // CGIM stop_sequence for AMB equals the static GTFS
        // stop_sequence (0-based; verified live 2026-12-25).
        const update = entity.updates.find(u => u.seq === entry.seq);
        if (!update) continue;
        const timepoints = new Map<number, number>();
        seqStops.forEach(s => { if (s.arr >= 0) timepoints.set(s.seq, s.arr); });
        pushDep(route.line, trip.headsign, update.time,
          bcnCgimDelaySec(entity, timepoints), 'bus', tripId);
      }
    };

    const addFgc = async (rawId: string) => {
      const staticData = await ensureBarcelonaStatic().catch(() => bcnStatic);
      if (!staticData) throw new Error('FGC static GTFS unavailable');
      const entities = await ensureBarcelonaFgcTu();
      for (const e of entities) {
        const tu: any = e.tripUpdate;
        const tripId = String(tu.trip.tripId);
        const trip = staticData.fgcTrips.get(tripId);
        const route = trip ? staticData.fgcRoutes.get(trip.routeId) : undefined;
        if (!trip || !route) continue;
        const update = (tu.stopTimeUpdate || []).find((u: any) => String(u.stopId || '') === rawId);
        if (!update) continue;
        const time = Number(update.arrival?.time || update.departure?.time || 0);
        if (!time) continue;
        let delaySec: number | null = typeof tu.delay === 'number' ? tu.delay : null;
        if (delaySec === null && tu.trip.startDate) {
          const seqStops = (staticData.fgcTripStops.get(tripId) || '').split(';').filter(Boolean)
            .map(s => { const [, sid, arr] = s.split(':'); return { sid, arr: Number(arr) }; });
          const entry = seqStops.find(s => s.sid === rawId);
          if (entry && entry.arr >= 0) {
            const schedMs = bcnServiceEpochMs(String(tu.trip.startDate), entry.arr);
            if (schedMs !== null) {
              const d = time - Math.round(schedMs / 1000);
              delaySec = Math.abs(d) <= 7200 ? d : null;
            }
          }
        }
        pushDep(route.line, trip.headsign, time, delaySec, route.type, tripId);
      }
    };

    const jobs: Promise<void>[] = [];
    if (stopId.startsWith('BCN_TMB_')) {
      const rawId = stopId.slice('BCN_TMB_'.length);
      jobs.push(addTmb([rawId]));
      const code = rawId.split('.')[1];
      if (code && /^\d+$/.test(code)) jobs.push(addAmb(code.padStart(6, '0')));
    } else if (stopId.startsWith('BCN_AMB_')) {
      const rawId = stopId.slice('BCN_AMB_'.length);
      jobs.push(addAmb(rawId));
      const code = rawId.replace(/^0+(?=\d)/, '');
      const tmb = ensureBarcelonaTmbStatic();
      if (tmb && /^\d+$/.test(code)) {
        const twinIds = [...tmb.stops.keys()].filter(id => id.split('.')[1] === code);
        if (twinIds.length > 0) jobs.push(addTmb(twinIds));
      }
    } else if (stopId.startsWith('BCN_FGC_')) {
      jobs.push(addFgc(stopId.slice('BCN_FGC_'.length)));
    } else if (stopId.startsWith('BCN_TRAM_')) {
      const rawId = stopId.slice('BCN_TRAM_'.length); // TBX_1001 / TBS_2003
      jobs.push((async () => {
        const tram = ensureBarcelonaTramStatic();
        if (!tram) throw new Error('TRAM static cache unavailable');
        const entities = await ensureBarcelonaTramTu();
        for (const { network, entity } of entities) {
          const tu = entity.tripUpdate;
          const routeId = `${network === 1 ? 'TBX' : 'TBS'}_${String(tu.trip.routeId || '').trim()}`;
          const route = tram.routes.get(routeId);
          if (!route) continue;
          const prefix = network === 1 ? 'TBX_' : 'TBS_';
          const updates = tu.stopTimeUpdate || [];
          const match = updates.find((u: any) => prefix + String(u.stopId || '') === rawId);
          if (!match) continue;
          const time = Number(match.departure?.time || match.arrival?.time || 0);
          const last = updates[updates.length - 1];
          const headsign = tram.stops.get(prefix + String(last?.stopId || ''))?.name || route.line;
          pushDep(route.line, headsign, time, null, 'tram', String(tu.trip.tripId || ''));
        }
      })());
    } else {
      return res.status(400).json({ success: false, message: 'Unknown Barcelona stopId' });
    }

    const results = await Promise.allSettled(jobs);
    if (results.every(r => r.status === 'rejected')) {
      const first = results[0] as PromiseRejectedResult;
      return res.status(502).json({
        success: false,
        message: String(first.reason?.message || 'Departures unavailable'),
        departures: []
      });
    }
    departures.sort((a, b) => a.minutesUntil - b.minutesUntil);
    return res.json({ success: true, cityName: 'Barcelona', stopId, departures: departures.slice(0, 30) });
  });

  app.use('/api', (req, res) => res.status(404).json({ success: false, error: 'Unknown API endpoint: ' + req.originalUrl }));

  // Vite middleware for development or Static Asset serving in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite'); const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      // Missing assets/API must 404, not return index.html with 200:
      // a stale cached index referencing an old JS hash otherwise loads
      // HTML as a module script and the app white-screens.
      if (req.path.startsWith('/assets/') || req.path.startsWith('/api/') || /\.[a-z0-9]+$/i.test(req.path)) {
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT} [NODE_ENV=${process.env.NODE_ENV || 'development'}]`);

    // Pre-load Milano GeoJSON data in the background after the server is listening
    ensureMilanoData().then(() => {
      console.log('[Startup] Milano GeoJSON data preloaded.');
    }).catch((err) => {
      console.error('[Startup] Failed to preload Milano GeoJSON data:', err);
    });
    ensureBarcelonaStatic().then(() => {
      console.log('[Startup] Barcelona static GTFS preloaded.');
    }).catch((err) => {
      console.error('[Startup] Failed to preload Barcelona static GTFS:', err);
    });
    ensureBarcelonaTmbStatic();
    // Prewarm vehicle caches so the first map open after a restart does
    // not wait on upstream (Prague ~1.5 s, Barcelona up to the 5 s
    // source deadline), then keep recently-used cities fresh in the
    // background: polls always answer from cache in ~10 ms.
    if (GOLEMIO_READY) void refreshPragueVehicles().catch(() => {});
    void refreshOstravaVehicles().catch(() => {});
    void updateRomeVehiclesFromUpstream().catch(() => {});
    void refreshBarcelonaVehicles().catch(() => {});
    setInterval(() => {
      const now = Date.now();
      const recent = (p: string) => now - (lastVehiclesRequestAt.get(p) || 0) < 3 * 60 * 1000;
      if (recent('/golemio/vehicles') && pragueVehiclesCache.data.length > 0 && now - pragueVehiclesCache.timestamp > 10000) {
        void refreshPragueVehicles().catch(() => {});
      }
      if (recent('/ostrava/vehicles') && ostravaVehiclesCache.data.length > 0 && now - ostravaVehiclesCache.timestamp > 10000) {
        void refreshOstravaVehicles().catch(() => {});
      }
      if (recent('/rome/vehicles') && romeVehiclesCache.data.length > 0 && now - romeVehiclesCache.timestamp > 20000) {
        void updateRomeVehiclesFromUpstream().catch(() => {});
      }
      if (recent('/barcelona/vehicles') && bcnVehiclesCache.payload && now - bcnVehiclesCache.timestamp > BCN_VEHICLES_CACHE_MS) {
        void refreshBarcelonaVehicles().catch(() => {});
      }
    }, 5000).unref?.();
    ensureBarcelonaCgim().then((entities) => {
      console.log(`[Startup] Barcelona CGIM TripUpdates preloaded (${entities.length} trips).`);
    }).catch((err) => {
      console.error('[Startup] Failed to preload Barcelona CGIM TripUpdates:', err?.message);
    });
  });
}

startServer();
