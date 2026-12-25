// Ostrava (DPO - Dopravní podnik Ostrava / ODIS) Fleet & Transit Data
import { TransitStop, VehicleSpecs } from './transitData';

export interface OstravaRouteShapeResponse {
  success: boolean;
  lineId: string;
  shapeId?: string;
  direction?: string;
  pointCount: number;
  path: [number, number][];
  stops: TransitStop[];
  cityName: string;
}

export function toSafeProxyUrl(url: string, width = 1200): string {
  if (!url) return '';
  if (url.startsWith('/api/') || url.startsWith('data:')) return url;
  return `/api/proxy-image?url=${encodeURIComponent(url)}`;
}

// Major transfer hubs and terminals in Ostrava
export const OSTRAVA_MAJOR_STOPS: TransitStop[] = [
  { id: 'ost_10001', name: 'Hlavní nádraží', lat: 49.85055, lng: 18.26844, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_80021', name: 'Náměstí Republiky', lat: 49.83124, lng: 18.27762, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_1150001', name: 'Karolina', lat: 49.83273, lng: 18.28682, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_380003', name: 'Mariánské náměstí', lat: 49.82708, lng: 18.25827, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_180001', name: 'Svinov, mosty', lat: 49.82132, lng: 18.20914, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_180005', name: 'Svinov, nádraží', lat: 49.82084, lng: 18.21550, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_190001', name: 'Poruba, Vřesinská', lat: 49.82684, lng: 18.15812, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_195001', name: 'Poruba, Alšovo nám.', lat: 49.83152, lng: 18.16781, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_198001', name: 'Poruba, Vozovna', lat: 49.82894, lng: 18.17942, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_700001', name: 'Hranečník', lat: 49.82420, lng: 18.31880, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_4770001', name: 'Dubina', lat: 49.77032, lng: 18.24567, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_120001', name: 'Vítkovice, Mírové nám.', lat: 49.81439, lng: 18.26482, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_1650001', name: 'SPORT ARÉNA', lat: 49.80462, lng: 18.25088, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_810001', name: 'Hrabůvka, kostel', lat: 49.78638, lng: 18.26662, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_820001', name: 'Hrabůvka, Poliklinika', lat: 49.78489, lng: 18.25973, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_550001', name: 'Výškovice', lat: 49.77355, lng: 18.22298, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_600001', name: 'Zábřeh, Kotva', lat: 49.79166, lng: 18.23779, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_350001', name: 'Hulváky', lat: 49.82395, lng: 18.24150, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_520001', name: 'Nová huť, jižní brána', lat: 49.79150, lng: 18.33710, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_530001', name: 'Nová huť, hl. brána', lat: 49.80210, lng: 18.32980, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_310001', name: 'Muglinovská', lat: 49.84901, lng: 18.27801, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_320001', name: 'Křižíkova', lat: 49.84550, lng: 18.28043, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_330001', name: 'Stodolní', lat: 49.83672, lng: 18.28573, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_340001', name: 'Elektra', lat: 49.83427, lng: 18.28795, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_470001', name: 'Krajský úřad', lat: 49.83038, lng: 18.27219, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_460001', name: 'Dům energetiky', lat: 49.82927, lng: 18.26513, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_480001', name: 'Vítkovice, vys. pece (Dolní Vítkovice)', lat: 49.81890, lng: 18.27850, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_490001', name: 'Vozovna Křivá', lat: 49.84210, lng: 18.29120, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_500001', name: 'Plynárny', lat: 49.84430, lng: 18.29340, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_510001', name: 'Most Miloše Sýkory', lat: 49.83590, lng: 18.29650, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_560001', name: 'ZOO', lat: 49.84650, lng: 18.32180, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_570001', name: 'Michálkovice', lat: 49.84320, lng: 18.35120, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_580001', name: 'Bohumín, žel.st.', lat: 49.90066, lng: 18.35947, zoneId: '77', cityName: 'Ostrawa', companyId: 88 },
  { id: 'ost_590001', name: 'Havířov, žel.st.', lat: 49.79101, lng: 18.41313, zoneId: '77', cityName: 'Ostrawa', companyId: 88 }
];

// Ostrava Lines definitions with realistic colors and names
export const OSTRAVA_DEFAULT_LINES = [
  // Trams
  { id: '1', name: '1', type: 'tram', color: '#1e3a8a', title: 'Hlavní nádraží – Dubina', category: 'tramwaj' },
  { id: '2', name: '2', type: 'tram', color: '#047857', title: 'Hlavní nádraží – Výškovice', category: 'tramwaj' },
  { id: '3', name: '3', type: 'tram', color: '#b91c1c', title: 'Dubina – Poruba, Vřesinská', category: 'tramwaj' },
  { id: '4', name: '4', type: 'tram', color: '#c026d3', title: 'Nová huť, již. brána – Martinov', category: 'tramwaj' },
  { id: '5', name: '5', type: 'tram', color: '#ea580c', title: 'Poruba, Vřesinská – Budišovice, Zátiší', category: 'tramwaj' },
  { id: '6', name: '6', type: 'tram', color: '#0284c7', title: 'Mor. Ostrava, Plynárny – Výškovice', category: 'tramwaj' },
  { id: '7', name: '7', type: 'tram', color: '#4f46e5', title: 'Výškovice – Poruba, Vřesinská', category: 'tramwaj' },
  { id: '8', name: '8', type: 'tram', color: '#dc2626', title: 'Hlavní nádraží – Poruba, Vřesinská', category: 'tramwaj' },
  { id: '10', name: '10', type: 'tram', color: '#0d9488', title: 'Dubina – Hranečník', category: 'tramwaj' },
  { id: '11', name: '11', type: 'tram', color: '#15803d', title: 'Mor. Ostrava, Plynárny – Zábřeh', category: 'tramwaj' },
  { id: '12', name: '12', type: 'tram', color: '#7c3aed', title: 'Dubina – Hranečník', category: 'tramwaj' },
  { id: '14', name: '14', type: 'tram', color: '#db2777', title: 'Přívoz, Hlučínská – Výškovice', category: 'tramwaj' },
  { id: '15', name: '15', type: 'tram', color: '#ca8a04', title: 'Výškovice – Dubina', category: 'tramwaj' },
  { id: '17', name: '17', type: 'tram', color: '#0891b2', title: 'Dubina – Poruba, Vřesinská', category: 'tramwaj' },
  { id: '18', name: '18', type: 'tram', color: '#4338ca', title: 'Hlavní nádraží – Dubina', category: 'tramwaj' },
  { id: '19', name: '19', type: 'tram', color: '#be123c', title: 'Dubina – Martinov', category: 'tramwaj' },

  // Trolleybuses
  { id: '101', name: '101', type: 'trolleybus', color: '#0284c7', title: 'Hlavní nádraží – Hranečník', category: 'trolejbus' },
  { id: '102', name: '102', type: 'trolleybus', color: '#7c3aed', title: 'Hlavní nádraží – Karolina / Dílny DP', category: 'trolejbus' },
  { id: '103', name: '103', type: 'trolleybus', color: '#059669', title: 'Náměstí Republiky – Koblov', category: 'trolejbus' },
  { id: '104', name: '104', type: 'trolleybus', color: '#d97706', title: 'Náměstí Republiky – Michálkovice', category: 'trolejbus' },
  { id: '105', name: '105', type: 'trolleybus', color: '#e11d48', title: 'Náměstí Republiky – Koblov', category: 'trolejbus' },
  { id: '106', name: '106', type: 'trolleybus', color: '#2563eb', title: 'Hlavní nádraží – Důl Heřmanice', category: 'trolejbus' },
  { id: '107', name: '107', type: 'trolleybus', color: '#9333ea', title: 'Slezská Ostrava, Hranečník – Sídliště Fifejdy', category: 'trolejbus' },
  { id: '108', name: '108', type: 'trolleybus', color: '#06b6d4', title: 'Hlavní nádraží – Stodolní / Michálkovice', category: 'trolejbus' },
  { id: '109', name: '109', type: 'trolleybus', color: '#10b981', title: 'Hranečník – Důl Heřmanice', category: 'trolejbus' },
  { id: '111', name: '111', type: 'trolleybus', color: '#f59e0b', title: 'Hlavní nádraží – Důl Heřmanice', category: 'trolejbus' },
  { id: '112', name: '112', type: 'trolleybus', color: '#6366f1', title: 'Hlavní nádraží – Hulváky', category: 'trolejbus' },
  { id: '113', name: '113', type: 'trolleybus', color: '#ec4899', title: 'Koblov – Michálkovice', category: 'trolejbus' },

  // Buses
  { id: '20', name: '20', type: 'bus', color: '#0080b7', title: 'Svinov, nádraží – Poruba, Studentská', category: 'autobus' },
  { id: '21', name: '21', type: 'bus', color: '#d97706', title: 'Svinov, mosty – Hranečník', category: 'autobus' },
  { id: '24', name: '24', type: 'bus', color: '#16a34a', title: 'Křižíkova – Radvanice, Ozo', category: 'autobus' },
  { id: '31', name: '31', type: 'bus', color: '#0284c7', title: 'Výškovice – Koblov', category: 'autobus' },
  { id: '37', name: '37', type: 'bus', color: '#9333ea', title: 'Svinov, mosty – Studentská', category: 'autobus' },
  { id: '40', name: '40', type: 'bus', color: '#dc2626', title: 'Poruba, Opavská – Svinov, mosty', category: 'autobus' },
  { id: '41', name: '41', type: 'bus', color: '#2563eb', title: 'Výškovice – Vratimov, Kartonážka', category: 'autobus' },
  { id: '48', name: '48', type: 'bus', color: '#059669', title: 'Poruba, Opavská – Hrabová, PZ', category: 'autobus' },
  { id: '54', name: '54', type: 'bus', color: '#ca8a04', title: 'Svinov, mosty – Zábřeh', category: 'autobus' },
  { id: '61', name: '61', type: 'bus', color: '#db2777', title: 'Výškovice – Nová huť, jižní brána', category: 'autobus' }
];

export function identifyOstravaModel(
  vehicleType: string,
  sideNum: string,
  lineId: string,
  carrier: string
): string {
  const num = parseInt(sideNum.replace(/[^0-9]/g, ''), 10);
  const lineNum = parseInt(lineId, 10);

  if (vehicleType === 'tram' || (lineNum >= 1 && lineNum <= 19)) {
    if (num >= 1751 && num <= 1788) return 'Škoda 39T ForCity Smart';
    if ((num >= 1701 && num <= 1740) || (num >= 1501 && num <= 1540)) return 'Stadler Tango NF2 (nOVA)';
    if (num >= 1401 && num <= 1450) return 'Pragoimex Vario LF2+';
    if (num >= 1311 && num <= 1399) return 'Pragoimex Vario LF';
    if (num >= 1601 && num <= 1650) return 'Pragoimex Vario LF3 / LF3/2';
    if (num >= 1251 && num <= 1260) return 'Inekon 01 Trio';
    if (num >= 1500 && num < 1515) return 'Tatra KT8D5.RN1';
    if (num >= 1101 && num <= 1138) return 'ČKD Tatra T6A5';
    if (num >= 900 && num <= 1050) return 'Tatra T3R.P';
    return 'Stadler Tango NF2';
  }

  if (vehicleType === 'trolleybus' || (lineNum >= 101 && lineNum <= 113)) {
    if (num >= 3741 && num <= 3760) return 'Škoda 36Tr T\'City (bateryjny)';
    if (num >= 3801 && num <= 3830) return 'Škoda 27Tr Solaris (18M przegubowy)';
    if (num >= 3701 && num <= 3740) return 'Škoda 26Tr Solaris (12M)';
    if (num >= 3951 && num <= 3965) return 'SOR TNS 12 (bateryjny)';
    if (num >= 3601 && num <= 3650) return 'Solaris Trollino 12 / 15';
    if (num >= 3300 && num <= 3330) return 'Škoda 21Tr';
    return 'Škoda 26Tr Solaris';
  }

  if (vehicleType === 'train' || carrier.includes('dráhy') || carrier.includes('RegioJet')) {
    if (carrier.includes('RegioJet')) return 'Siemens Vectron / Bombardier Traxx';
    return 'ČD RegioPanter (seria 650/640) / CityElefant (seria 471)';
  }

  // Buses
  if (num >= 7850 && num <= 7950) return 'Solaris Urbino 18 IV CNG';
  if (num >= 7150 && num <= 7250) return 'Solaris Urbino 12 IV CNG';
  if (num >= 5051 && num <= 5060) return 'Solaris Urbino 12 Hydrogen (Wodorowy)';
  if (num >= 5000 && num <= 5050) return 'Solaris Urbino 12 Electric (Bateryjny)';
  if (num >= 4501 && num <= 4530) return 'Solaris Urbino 10.5 IV';
  if (num >= 4101 && num <= 4160) return 'SOR NS 12 CNG / NB 12';
  if (num >= 6001 && num <= 6025) return 'Rošero First FCLLI (minibus)';
  if (num >= 7000 && num <= 7149) return 'Solaris Urbino 12 III CNG';
  if (num >= 7701 && num <= 7780) return 'Solaris Urbino 18 III CNG';

  // Regional carriers (Transdev, Z-Group, CSAD, Arriva)
  if (carrier.toLowerCase().includes('transdev')) return 'Iveco Crossway LE 12M / MAN Lion\'s City 12C';
  if (carrier.toLowerCase().includes('z-group')) return 'Iveco Crossway LE 12M / Setra S 415 LE';
  if (carrier.toLowerCase().includes('havířov') || carrier.toLowerCase().includes('karviná')) return 'Scania Citywide LF / SOR CN 12';
  if (carrier.toLowerCase().includes('arriva')) return 'Iveco Crossway LE 12M / SOR ICN 12';
  if (carrier.toLowerCase().includes('mdpo')) return 'Solaris Urbino 12 IV / Škoda 32Tr';

  return 'Solaris Urbino 12 CNG';
}

export function getOstravaVehicleSpecs(sideNumber: string, vehicleContext?: any): VehicleSpecs {
  const cleanSide = String(sideNumber || '').replace(/[^0-9]/g, '');
  const num = parseInt(cleanSide, 10);
  const line = String(vehicleContext?.lineId || vehicleContext?.line || vehicleContext?.routeId || '').trim();
  const lineNum = parseInt(line, 10);
  const vType = String(vehicleContext?.vehicleType || vehicleContext?.type || '').toLowerCase();
  const ctxCarrier = String(vehicleContext?.carrier || vehicleContext?.operator || 'Dopravní podnik Ostrava a.s. (DPO)').trim();

  const seznamUrl = cleanSide
    ? `https://seznam-autobusu.cz/seznam?evc=${encodeURIComponent(cleanSide)}`
    : `https://seznam-autobusu.cz/provozovatel/dopravni-podnik-ostrava`;

  let brand = 'Stadler Rail';
  let model = 'Tango NF2 (nOVA)';
  let year = 2018;
  let length: number | undefined = 24.9;
  let seats = 61;
  let standingPlaces = 127;
  let hasAc = true;
  let hasLowFloor = true;
  let wheelchairsRamp = true;
  let usb = true;
  let driveType = 'Elektryczny 600V DC (4x 87 kW silniki asynchroniczne)';
  let type: 'tram' | 'bus' = 'tram';
  let transportationType = 'Tramwaj';
  let carrier = ctxCarrier;
  let trivia = 'Nowoczesny, w 100% niskopodłogowy tramwaj wyprodukowany specjalnie dla Ostrawy przez szwajcarski koncern Stadler w fabryce w Siedlcach (dane: seznam-autobusu.cz).';
  let description = 'Wyposażony w pełną klimatyzację przestrzeni pasażerskiej, gniazda USB, system zapowiedzi głosowych i monitoring DPO.';
  let photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Stadler_Tango_NF2_%C4%8D._1739.jpg?width=900');
  let photos: Array<{ url: string; copyright?: string }> = [
    { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Stadler_Tango_NF2_%C4%8D._1739.jpg?width=900'), copyright: 'DPO / Wikimedia Commons / seznam-autobusu.cz' },
    { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Stadler_Tango_NF2_%C4%8D._1704.jpg?width=900'), copyright: 'DPO Ostrava (Stadler Tango)' }
  ];

  // 1. Trams (Lines 1-19 or side numbers)
  if (vType === 'tram' || (lineNum >= 1 && lineNum <= 19) || (num >= 900 && num <= 1799)) {
    type = 'tram';
    transportationType = 'Tramwaj';
    carrier = 'Dopravní podnik Ostrava a.s. (DPO Tramvaje)';

    if (num >= 1751 && num <= 1788) {
      brand = 'Škoda Transportation';
      model = '39T ForCity Smart';
      year = 2021;
      length = 31.4;
      seats = 60;
      standingPlaces = 140;
      trivia = 'Najnowszy dwuczłonowy tramwaj ze skrętnymi wózkami, charakteryzujący się cichą jazdą i bardzo wydajną klimatyzacją (dane: seznam-autobusu.cz).';
      description = '100% niskopodłogowy tramwaj z najnowocześniejszym wyposażeniem pokładowym i dynamiczną informacją LCD.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_%C5%A0koda_39T_ForCity_Smart_%C4%8D._1777.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_%C5%A0koda_39T_ForCity_Smart_%C4%8D._1777.jpg?width=900'), copyright: 'DPO / Wikimedia (Škoda 39T)' }
      ];
    } else if (num >= 1311 && num <= 1450) {
      brand = 'Pragoimex / KOS Krnov';
      model = num >= 1401 ? 'Vario LF2+' : 'Vario LF';
      year = 2012;
      length = num >= 1401 ? 22.6 : 15.1;
      seats = num >= 1401 ? 46 : 32;
      standingPlaces = num >= 1401 ? 94 : 68;
      driveType = 'Elektryczny TV Europulse (asynchroniczny)';
      trivia = 'Częściowo niskopodłogowy czeski tramwaj z obniżoną częścią środkową, zmodernizowany w ostrawskich warsztatach Martinov (dane: seznam-autobusu.cz).';
      description = 'Popularny model taboru tramwajowego w Ostrawie i Ołomuńcu z rampą dla osób o ograniczonej sprawności ruchowej.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Tram_Vario_LF_Ostrava.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Tram_Vario_LF_Ostrava.jpg?width=900'), copyright: 'DPO / Wikimedia (Vario LF)' },
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Vario_LF2%2B_%C4%8D._1411.jpg?width=900'), copyright: 'DPO / Wikimedia (Vario LF2+)' }
      ];
    } else if (num >= 900 && num <= 1199) {
      brand = 'ČKD Tatra / DPO';
      model = 'T3R.P (modernizacja)';
      year = 2004;
      length = 14.0;
      seats = 23;
      standingPlaces = 87;
      hasLowFloor = false;
      wheelchairsRamp = false;
      hasAc = false;
      driveType = 'Elektryczny TV Progress (IGBT)';
      trivia = 'Klasyczna, zmodernizowana czeska Tatra T3 wyposażona w aparaturę Progress i nowe drzwi płatowe (dane: seznam-autobusu.cz).';
      description = 'Niezawodny wagon wysokopodłogowy z tradycyjnym ostrawskim malowaniem niebiesko-białym.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Tatra_T3_%C4%8D._8204.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Tatra_T3_%C4%8D._8204.jpg?width=900'), copyright: 'DPO / Wikimedia (Tatra T3)' }
      ];
    }
  }
  // 2. Trolleybuses (Lines 101-113 or side numbers 3000-3999)
  else if (vType === 'trolleybus' || (lineNum >= 101 && lineNum <= 113) || (num >= 3000 && num <= 3999)) {
    type = 'bus';
    transportationType = 'Trolejbus';
    carrier = 'Dopravní podnik Ostrava a.s. (DPO Trolejbusy)';

    if (num >= 3801 && num <= 3830) {
      brand = 'Škoda / Solaris';
      model = '27Tr Solaris (przegubowy)';
      year = 2018;
      length = 18.0;
      seats = 41;
      standingPlaces = 115;
      driveType = 'Elektryczny 600V DC (silnik asynchroniczny 250 kW)';
      trivia = 'Pojemny, 18-metrowy trolejbus przegubowy na nadwoziu Solaris Urbino IV z osprzętem elektrycznym Škoda Electric (dane: seznam-autobusu.cz).';
      description = '100% niskopodłogowy trolejbus z klimatyzacją, zapowiedziami przystanków i gniazdami ładowania USB.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Trolejbus_%C5%A0KODA_27Tr_%28Ostrava_%C4%8D._3814%29.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Trolejbus_%C5%A0KODA_27Tr_%28Ostrava_%C4%8D._3814%29.jpg?width=900'), copyright: 'DPO / Wikimedia (Škoda 27Tr)' }
      ];
    } else if (num >= 3741 && num <= 3760) {
      brand = 'Škoda Electric';
      model = '36Tr T\'City (Bateryjny)';
      year = 2022;
      length = 12.0;
      seats = 27;
      standingPlaces = 65;
      driveType = 'Trakcyjny 600V DC + Baterie trakcyjne LFP do jazdy bez sieci (do 15 km)';
      trivia = 'Innowacyjny trolejbus z bateriami trakcyjnymi pozwalającymi na obsługę odcinków bez sieci trakcyjnej (dane: seznam-autobusu.cz).';
      description = 'Wyposażony w automatyczne odbieraki prądu podnoszone pod siecią za naciśnięciem przycisku z kabiny kierowcy.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Trolejbus_%C5%A0KODA_36Tr_DPO_3744_%28Ostrava_-_Mich%C3%A1lkovick%C3%A1%29.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Trolejbus_%C5%A0KODA_36Tr_DPO_3744_%28Ostrava_-_Mich%C3%A1lkovick%C3%A1%29.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    } else {
      brand = 'Škoda / Solaris';
      model = '26Tr Solaris (12M)';
      year = 2016;
      length = 12.0;
      seats = 30;
      standingPlaces = 68;
      driveType = 'Elektryczny 600V DC (silnik asynchroniczny 160 kW)';
      trivia = 'Podstawowy trolejbus solowy floty ostrawskiej, łączący niezawodną konstrukcję Solaris Urbino z napędem Škoda (dane: seznam-autobusu.cz).';
      description = 'W pełni niskopodłogowy pojazd z platformą dla wózków inwalidzkich i portami USB.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Trolejbus_%C5%A0KODA_26Tr_DPO_3727_%28Ostrava_-_smy%C4%8Dka_N%C3%A1m%C4%9Bst%C3%AD_Republiky%29.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Trolejbus_%C5%A0KODA_26Tr_DPO_3727_%28Ostrava_-_smy%C4%8Dka_N%C3%A1m%C4%9Bst%C3%AD_Republiky%29.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    }
  }
  // 3. Buses (Lines 20-99 and others)
  else {
    type = 'bus';
    transportationType = 'Autobus';
    carrier = ctxCarrier || 'Dopravní podnik Ostrava a.s. (DPO Autobusy)';

    const isDpo = carrier.includes('DPO') || carrier.includes('Dopravní podnik Ostrava');

    if (isDpo && num >= 7850 && num <= 7950) {
      brand = 'Solaris Bus & Coach';
      model = 'Urbino 18 IV CNG';
      year = 2020;
      length = 18.0;
      seats = 40;
      standingPlaces = 105;
      driveType = 'Gaz ziemny CNG (Cummins ISLG 320 KM, Euro 6D)';
      trivia = 'Ekologiczny autobus przegubowy zasilany sprężonym gazem ziemnym CNG, znacząco redukujący emisję cząstek stałych w aglomeracji śląskiej (dane: seznam-autobusu.cz).';
      description = 'Wyposażony w klimatyzację całopojazdową, ładowarki USB, bramki liczenia pasażerów oraz płatności zbliżeniowe ODISka.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_IV_18_CNG_%C4%8D._7892_during_snowfall.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_IV_18_CNG_%C4%8D._7892_during_snowfall.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    } else if (isDpo && num >= 5051 && num <= 5060) {
      brand = 'Solaris Bus & Coach';
      model = 'Urbino 12 Hydrogen';
      year = 2023;
      length = 12.0;
      seats = 30;
      standingPlaces = 55;
      driveType = 'Wodorowe ogniwa paliwowe Ballard 70 kW + silniki w piastach kół ZF AxTrax';
      trivia = 'Wodorowy autobus bezemisyjny testowany i wdrażany przez DPO z zasięgiem do 350 km na jednym tankowaniu wodoru (dane: seznam-autobusu.cz).';
      description = 'Zeroemisyjny pojazd miejski emitujący jedynie parę wodną, z kompletem udogodnień dla pasażerów.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    } else if (isDpo && num >= 5000 && num <= 5050) {
      brand = 'Solaris Bus & Coach';
      model = 'Urbino 12 Electric';
      year = 2022;
      length = 12.0;
      seats = 30;
      standingPlaces = 55;
      driveType = 'Elektryczny bateryjny High Energy 400 kWh + pantograf szybkiego ładowania OppCharge';
      trivia = 'Bateryjny elektrobus miejski stacjonujący w zajezdni Hranečník i ładowany ultrzybką stacją pantografową (dane: seznam-autobusu.cz).';
      description = 'Zeroemisyjny pojazd miejski z klimatyzacją i ładowarkami USB.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    } else if (isDpo && num >= 4501 && num <= 4530) {
      brand = 'Solaris Bus & Coach';
      model = 'Urbino 10.5 IV';
      year = 2021;
      length = 10.5;
      seats = 26;
      standingPlaces = 54;
      driveType = 'Diesel Euro 6 (Cummins B6.7)';
      trivia = 'Zwrotny midibus przeznaczony do obsługi wąskich ulic i linii o umiarkowanym potoku pasażerskim (dane: seznam-autobusu.cz).';
      description = '100% niskopodłogowy autobus ze wszystkimi udogodnieniami DPO.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    } else if (isDpo) {
      brand = 'Solaris Bus & Coach';
      model = num >= 7150 ? 'Urbino 12 IV CNG' : 'Urbino 12 III CNG';
      year = num >= 7150 ? 2019 : 2015;
      length = 12.0;
      seats = 31;
      standingPlaces = 59;
      driveType = 'Gaz ziemny CNG (Cummins ISLG 280 KM, Euro 6)';
      trivia = 'Nowoczesny i ekologiczny autobus miejski stanowiący trzon ekologicznej floty DPO Ostrava (dane: seznam-autobusu.cz).';
      description = '100% niskopodłogowy pojazd z klimatyzacją, zapowiedziami głosowymi i monitoringiem 360°.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Ostrava%2C_Solaris_Urbino_III_12_CNG_%C4%8D._7147.jpg?width=900'), copyright: 'DPO / Wikimedia' }
      ];
    } else {
      brand = 'Iveco Bus / SOR';
      model = 'Crossway LE / SOR CN 12';
      year = 2021;
      length = 12.0;
      seats = 41;
      standingPlaces = 39;
      hasAc = true;
      hasLowFloor = true;
      wheelchairsRamp = true;
      usb = true;
      driveType = 'Diesel (Iveco Tector 7, Euro 6) / CNG';
      trivia = 'Niezwykle popularny autobus regionalny o obniżonym wejściu, obsługujący linie podmiejskie w całym regionie morawsko-śląskim (ODIS, dane: seznam-autobusu.cz).';
      description = 'Wygodne, wysokie fotele przystosowane do dłuższych podróży podmiejskich, klimatyzacja oraz gniazda USB dla pasażerów.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/d/dd/Z-Group_Bus_Iveco_Crossway_LE_Line_822361.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/d/dd/Z-Group_Bus_Iveco_Crossway_LE_Line_822361.jpg'), copyright: 'Wikimedia Commons' }
      ];
    }
  }

  return {
    sideNumber: sideNumber || String(num || '1501'),
    brand,
    model,
    year,
    carrier,
    status: 'W ruchu',
    length,
    seats,
    standingPlaces,
    hasAc,
    hasLowFloor,
    wheelchairsRamp,
    usb,
    driveType,
    type,
    transportationType,
    trivia,
    description,
    photo,
    photos,
    url: seznamUrl,
    externalDatabaseUrl: seznamUrl,
    externalDatabaseName: 'seznam-autobusu.cz'
  };
}
