// Vienna (Wiener Linien / VOR - Verkehrsverbund Ost-Region) Fleet & Transit Data
import { TransitStop, VehicleSpecs } from './transitData';

export interface ViennaRouteShapeResponse {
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

export const VIENNA_STOPS: Record<string, TransitStop> = {
  'wien_1001': { id: 'wien_1001', name: 'Stephansplatz (U1, U3)', lat: 48.2085, lng: 16.3721, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1002': { id: 'wien_1002', name: 'Karlsplatz (U1, U2, U4, Tram)', lat: 48.1998, lng: 16.3698, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1003': { id: 'wien_1003', name: 'Wien Hauptbahnhof (U1, S-Bahn, Tram)', lat: 48.1852, lng: 16.3768, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1004': { id: 'wien_1004', name: 'Westbahnhof (U3, U6, Tram)', lat: 48.1970, lng: 16.3380, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1005': { id: 'wien_1005', name: 'Praterstern (U1, U2, S-Bahn)', lat: 48.2183, lng: 16.3920, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1006': { id: 'wien_1006', name: 'Schottentor (U2, Tram D, 1, 37, 38, 40, 41, 42, 43, 44)', lat: 48.2148, lng: 16.3619, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1007': { id: 'wien_1007', name: 'Schwedenplatz (U1, U4, Tram 1, 2)', lat: 48.2115, lng: 16.3775, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1008': { id: 'wien_1008', name: 'Volkstheater (U3, Tram 49, 48A)', lat: 48.2052, lng: 16.3582, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1009': { id: 'wien_1009', name: 'Spittelau (U4, U6, Tram D)', lat: 48.2355, lng: 16.3586, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1010': { id: 'wien_1010', name: 'Landstraße / Wien Mitte (U3, U4, S-Bahn, CAT)', lat: 48.2064, lng: 16.3852, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1011': { id: 'wien_1011', name: 'Floridsdorf (U6, S-Bahn, Tram 25, 26, 30, 31)', lat: 48.2561, lng: 16.4005, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1012': { id: 'wien_1012', name: 'Wien Meidling (U6, S-Bahn, Tram 62)', lat: 48.1747, lng: 16.3332, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1013': { id: 'wien_1013', name: 'Schönbrunn (U4)', lat: 48.1862, lng: 16.3195, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1014': { id: 'wien_1014', name: 'Kagran (U1, Tram 25)', lat: 48.2435, lng: 16.4332, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1015': { id: 'wien_1015', name: 'Hütteldorf (U4, S-Bahn, Westbahn)', lat: 48.1969, lng: 16.2625, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1016': { id: 'wien_1016', name: 'Oper, Karlsplatz (Tram Ringlinien)', lat: 48.2018, lng: 16.3688, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1017': { id: 'wien_1017', name: 'Rathaus (U2, Tram 2)', lat: 48.2109, lng: 16.3575, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1018': { id: 'wien_1018', name: 'Simmering (U3, Tram 71, S-Bahn)', lat: 48.1706, lng: 16.4201, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1019': { id: 'wien_1019', name: 'Ottakring (U3, Tram 46, 49, S-Bahn)', lat: 48.2111, lng: 16.3115, zoneId: '100', cityName: 'Wiedeń', companyId: 99 },
  'wien_1020': { id: 'wien_1020', name: 'Belvedere (Tram D, 71)', lat: 48.1923, lng: 16.3812, zoneId: '100', cityName: 'Wiedeń', companyId: 99 }
};

export const VIENNA_MAJOR_STOPS: TransitStop[] = Object.values(VIENNA_STOPS);

// Vienna Lines definitions with official Wiener Linien branding colors
export const VIENNA_LINES = [
  // Metro (U-Bahn)
  { id: 'U1', name: 'U1', type: 'metro', color: '#e11d48', title: 'Leopoldau ➔ Oberlaa' },
  { id: 'U2', name: 'U2', type: 'metro', color: '#9333ea', title: 'Seestadt ➔ Schottentor' },
  { id: 'U3', name: 'U3', type: 'metro', color: '#ea580c', title: 'Ottakring ➔ Simmering' },
  { id: 'U4', name: 'U4', type: 'metro', color: '#16a34a', title: 'Hütteldorf ➔ Heiligenstadt' },
  { id: 'U6', name: 'U6', type: 'metro', color: '#854d0e', title: 'Siebenhirten ➔ Floridsdorf' },
  
  // Trams (Straßenbahn)
  { id: 'D', name: 'D', type: 'tram', color: '#dc2626', title: 'Absberggasse ➔ Nußdorf, Beethovengang' },
  { id: 'O', name: 'O', type: 'tram', color: '#dc2626', title: 'Raxstraße, Rudolfshügelgasse ➔ Bruno-Marek-Allee' },
  { id: '1', name: '1', type: 'tram', color: '#dc2626', title: 'Stefan-Fadinger-Platz ➔ Prater, Hauptallee' },
  { id: '2', name: '2', type: 'tram', color: '#dc2626', title: 'Friedrich-Engels-Platz ➔ Dornbach' },
  { id: '5', name: '5', type: 'tram', color: '#dc2626', title: 'Praterstern ➔ Westbahnhof' },
  { id: '6', name: '6', type: 'tram', color: '#dc2626', title: 'Burggasse-Stadthalle ➔ Geiereckstraße' },
  { id: '9', name: '9', type: 'tram', color: '#dc2626', title: 'Gersthof, Wallrißstraße ➔ Westbahnhof' },
  { id: '10', name: '10', type: 'tram', color: '#dc2626', title: 'Dornbach ➔ Unter St. Veit, Hummelgasse' },
  { id: '11', name: '11', type: 'tram', color: '#dc2626', title: 'Otto-Probst-Platz ➔ Kaiserebersdorf' },
  { id: '18', name: '18', type: 'tram', color: '#dc2626', title: 'Burggasse-Stadthalle ➔ Schlachthausgasse' },
  { id: '25', name: '25', type: 'tram', color: '#dc2626', title: 'Floridsdorf ➔ Aspern, Oberdorfstraße' },
  { id: '26', name: '26', type: 'tram', color: '#dc2626', title: 'Strebersdorf ➔ Hausfeldstraße' },
  { id: '31', name: '31', type: 'tram', color: '#dc2626', title: 'Schottenring ➔ Stammersdorf' },
  { id: '38', name: '38', type: 'tram', color: '#dc2626', title: 'Schottentor ➔ Grinzing' },
  { id: '40', name: '40', type: 'tram', color: '#dc2626', title: 'Schottentor ➔ Gersthof, Herbeckstraße' },
  { id: '41', name: '41', type: 'tram', color: '#dc2626', title: 'Schottentor ➔ Pötzleinsdorf' },
  { id: '43', name: '43', type: 'tram', color: '#dc2626', title: 'Schottentor ➔ Neuwaldegg' },
  { id: '44', name: '44', type: 'tram', color: '#dc2626', title: 'Schottentor ➔ Dornbach' },
  { id: '46', name: '46', type: 'tram', color: '#dc2626', title: 'Ring, Volkstheater ➔ Joachimsthalerplatz' },
  { id: '49', name: '49', type: 'tram', color: '#dc2626', title: 'Ring, Volkstheater ➔ Hütteldorf, Bujattigasse' },
  { id: '60', name: '60', type: 'tram', color: '#dc2626', title: 'Westbahnhof ➔ Rodaun' },
  { id: '62', name: '62', type: 'tram', color: '#dc2626', title: 'Oper, Karlsplatz ➔ Lainz, Wolkersbergenstraße' },
  { id: '71', name: '71', type: 'tram', color: '#dc2626', title: 'Schottenring ➔ Kaiserebersdorf, Zinnergasse' },

  // Buses (Autobus)
  { id: '13A', name: '13A', type: 'bus', color: '#0284c7', title: 'Hauptbahnhof ➔ Alser Straße, Skodagasse' },
  { id: '14A', name: '14A', type: 'bus', color: '#0284c7', title: 'Reumannplatz ➔ Neubaugasse' },
  { id: '48A', name: '48A', type: 'bus', color: '#0284c7', title: 'Ring, Volkstheater ➔ Baumgartner Höhe' },
  { id: '59A', name: '59A', type: 'bus', color: '#0284c7', title: 'Oper, Karlsplatz ➔ Bahnhof Meidling' }
];

export function identifyViennaModel(
  vehicleType: string,
  sideNum: string,
  lineId: string
): string {
  const clean = String(sideNum || '').replace(/[^0-9]/g, '');
  const num = parseInt(clean, 10);
  const line = String(lineId || '').toUpperCase();

  if (line.startsWith('U') || vehicleType === 'metro') {
    if (line === 'U6') return 'Bombardier Type T / T1 (Wiener U-Bahn U6)';
    if (num >= 3800 || line === 'U1' || line === 'U3') return 'Siemens X-Wagen (Typ X - automatyczny)';
    if (num >= 3000 && num <= 3799) return 'Siemens V-Wagen (Typ V)';
    return 'Siemens V-Wagen (Wiener Linien U-Bahn)';
  }

  if (vehicleType === 'tram' || ['D', 'O', '1', '2', '5', '6', '9', '10', '11', '18', '25', '26', '30', '31', '33', '37', '38', '40', '41', '42', '43', '44', '46', '49', '52', '60', '62', '71'].includes(line)) {
    if (num >= 300 && num <= 499) return 'Bombardier / Alstom Flexity Wien (Typ D)';
    if (num >= 700 && num <= 799) return 'Siemens ULF-B1 (Ultra Low Floor 35M)';
    if (num >= 600 && num <= 699) return 'Siemens ULF-B (Ultra Low Floor 35M)';
    if (num >= 1 && num <= 99) return 'Siemens ULF-A / A1 (Ultra Low Floor 24M)';
    return 'Bombardier Flexity Wien (Typ D)';
  }

  // Bus
  if (num >= 8000 && num <= 8999) return 'Mercedes-Benz eCitaro G (Elektryczny 18M)';
  if (num >= 9000 && num <= 9999) return 'Mercedes-Benz Citaro C2 G (18M Przegubowy)';
  return 'Mercedes-Benz Citaro C2 NGT (Euro 6 / Gaz)';
}

export function getViennaVehicleSpecs(sideNumber: string, vehicleContext?: any): VehicleSpecs {
  const cleanSide = String(sideNumber || '').replace(/[^0-9]/g, '');
  const num = parseInt(cleanSide, 10);
  const line = String(vehicleContext?.lineId || vehicleContext?.line || vehicleContext?.routeId || '').trim().toUpperCase();
  const vType = String(vehicleContext?.vehicleType || vehicleContext?.type || '').toLowerCase();
  const ctxCarrier = String(vehicleContext?.carrier || vehicleContext?.operator || 'Wiener Linien GmbH & Co KG').trim();

  let brand = 'Bombardier / Alstom';
  let model = 'Flexity Wien (Typ D)';
  let year = 2021;
  let length: number | undefined = 34.0;
  let seats = 62;
  let standingPlaces = 149;
  let hasAc = true;
  let hasLowFloor = true;
  let wheelchairsRamp = true;
  let usb = true;
  let driveType = 'Elektryczny 600V DC (silniki asynchroniczne z rekuperacją energii)';
  let type: 'tram' | 'bus' = 'tram';
  let transportationType = 'Tramwaj';
  let carrier = ctxCarrier;
  let trivia = 'Nowoczesny, w 100% niskopodłogowy tramwaj Flexity Wien (Typ D) produkowany przez zakłady Alstom w Wiedniu (Donaustadt).';
  let description = 'Wyposażony w klimatyzację, zintegrowane monitory informacji pasażerskiej, strefy dla wózków i ładowarki USB.';
  let photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B1_Nr._796.jpg?width=900');
  let photos: Array<{ url: string; copyright?: string }> = [
    { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B1_Nr._796.jpg?width=900'), copyright: 'Wiener Linien / Wikimedia Commons' },
    { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B_Nr._653.jpg?width=900'), copyright: 'Wiener Linien (Siemens ULF-B)' }
  ];

  // 1. Metro (U-Bahn: U1, U2, U3, U4, U6)
  if (line.startsWith('U') || vType === 'metro') {
    type = 'tram';
    transportationType = 'Metro (U-Bahn)';
    carrier = 'Wiener Linien (U-Bahn Wien)';

    if (line === 'U6') {
      brand = 'Bombardier Wien Schienenfahrzeuge';
      model = 'Type T / T1 (U-Bahn U6)';
      year = 2014;
      length = 27.3;
      seats = 58;
      standingPlaces = 136;
      driveType = 'Trakcja górna 750V DC (silniki asynchroniczne)';
      trivia = 'Pojazdy linii U6 zasilane są z napowietrznej sieci trakcyjnej z uwagi na historyczny przebieg po zabytkowej estakadzie Wiener Stadtbahn zaprojektowanej przez Ottona Wagnera.';
      description = 'Klimatyzowany, niskopodłogowy skład U-Bahn dostosowany do pracy w wielotraktach po 4 wagony.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Bf_Handelskai%2C_T_2621.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Bf_Handelskai%2C_T_2621.jpg?width=900'), copyright: 'Wiener Linien / Wikimedia (Type T1)' }
      ];
    } else if (num >= 3800 || line === 'U1' || line === 'U3') {
      brand = 'Siemens Mobility';
      model = 'X-Wagen (Typ X - U-Bahn)';
      year = 2023;
      length = 111.2;
      seats = 200;
      standingPlaces = 728;
      driveType = 'Trzecia szyna 750V DC (automatyczny system ATO / GoA4 gotowy na linię U5)';
      trivia = 'Najnowocześniejszy 6-członowy pociąg metra w Wiedniu ze zintegrowanym systemem Dynamic Passenger Information (Fahrgastinfo Plus) wyświetlającym układ stacji i przesiadki na żywo.';
      description = 'Pociąg o konstrukcji w 100% przechodniej ze specjalną strefą bezbarierową dla osób niepełnosprawnych i rowerzystów.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/V-Wagen-Wien.png?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/V-Wagen-Wien.png?width=900'), copyright: 'Wiener Linien / Siemens Mobility' }
      ];
    } else {
      brand = 'Siemens / SGP';
      model = 'V-Wagen (Typ V - U-Bahn)';
      year = 2008;
      length = 111.2;
      seats = 260;
      standingPlaces = 650;
      driveType = 'Trzecia szyna 750V DC (silniki asynchroniczne 12x 140 kW)';
      trivia = 'Pierwszy w pełni klimatyzowany i jednoprzestrzenny pociąg wiedeńskiego metra, stanowiący trzon floty na liniach U1, U2, U3 i U4.';
      description = 'Sześcioczłonowy skład jednoprzestrzenny z systemem monitoringu wizyjnego oraz elektroniczną informacją LED.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/V-Wagen-Wien.png?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/V-Wagen-Wien.png?width=900'), copyright: 'Wiener Linien / Typ V' }
      ];
    }
  }
  // 2. Trams (Straßenbahn Wien)
  else if (vType === 'tram' || ['D', 'O', '1', '2', '5', '6', '9', '10', '11', '18', '25', '26', '30', '31', '33', '37', '38', '40', '41', '42', '43', '44', '46', '49', '52', '60', '62', '71'].includes(line)) {
    type = 'tram';
    transportationType = 'Tramwaj';
    carrier = 'Wiener Linien (Straßenbahn Wien)';

    if (num >= 700 && num <= 799) {
      brand = 'Siemens Mobility';
      model = 'ULF-B1 (Ultra Low Floor 35M)';
      year = 2014;
      length = 35.5;
      seats = 66;
      standingPlaces = 143;
      trivia = 'Kultowy wiedeński tramwaj ULF z najniższą podłogą na świecie (197 mm nad poziomem główki szyny), eliminujący konieczność budowy wysokich peronów.';
      description = 'Wieloczłonowy tramwaj bez klasycznych osi z niezależnie zawieszonymi kołami i napędem portalowym.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B1_Nr._796.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B1_Nr._796.jpg?width=900'), copyright: 'Wiener Linien / Siemens ULF' }
      ];
    } else {
      brand = 'Alstom / Bombardier';
      model = 'Flexity Wien (Typ D)';
      year = 2020;
      length = 34.0;
      seats = 62;
      standingPlaces = 149;
      trivia = 'Zaprojektowany z myślą o maksymalnej energooszczędności i komforcie cieplnym w wiedeńskich upałach tramwaj nowej generacji.';
      description = '100% niskiej podłogi, podwójne szyby atermiczne i nowoczesne oświetlenie ambientowe LED.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B_Nr._653.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Wien%2C_Siemens_ULF-B_Nr._653.jpg?width=900'), copyright: 'Wiener Linien (Flexity)' }
      ];
    }
  }
  // 3. Buses (Autobusse)
  else {
    type = 'bus';
    transportationType = 'Autobus';
    carrier = ctxCarrier || 'Wiener Linien (Autobus)';

    if (num >= 8000 && num <= 8999) {
      brand = 'Mercedes-Benz / EvoBus';
      model = 'eCitaro G (Elektryczny 18M)';
      year = 2023;
      length = 18.1;
      seats = 42;
      standingPlaces = 90;
      driveType = 'Elektryczny (Baterie NMC 3, 396 kWh + pantograf szybkiego ładowania)';
      trivia = 'W 100% bezemisyjny autobus elektryczny z ładowaniem na pętlach za pomocą pantografu odwróconego.';
      description = 'Klimatyzacja z pompą ciepła CO2, porty USB dla pasażerów i system asystenta martwego pola Sideguard Assist.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Mercedes-Benz_Citaro_Wiener_Linien.jpg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Mercedes-Benz_Citaro_Wiener_Linien.jpg?width=900'), copyright: 'Wiener Linien / Mercedes-Benz' }
      ];
    } else {
      brand = 'Mercedes-Benz / EvoBus';
      model = 'Citaro C2 NGT / G (Euro 6)';
      year = 2019;
      length = 18.1;
      seats = 44;
      standingPlaces = 96;
      driveType = 'Gaz ziemny CNG / Hybrydowy (Euro 6d)';
      trivia = 'Flota autobusowa Wiener Linien charakteryzuje się czerwono-białym malowaniem z charakterystycznym logo skrzydeł WL.';
      description = 'W pełni niskopodłogowy autobus z rampą wysuwaną dla osób z niepełnosprawnościami i monitoringiem HD.';
      photo = toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Citaro_Wiener_Linien_Freyung.jpeg?width=900');
      photos = [
        { url: toSafeProxyUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Citaro_Wiener_Linien_Freyung.jpeg?width=900'), copyright: 'Wiener Linien / EvoBus' }
      ];
    }
  }

  return {
    sideNumber: sideNumber || 'WL_001',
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
    photos
  };
}
