// Rome (Roma Servizi per la Mobilità / ATAC / Roma TPL) Fleet & Transit Data
import { TransitStop, VehicleSpecs } from './transitData';

export interface RomeRouteShapeResponse {
  success: boolean;
  lineId: string;
  shapeId?: string;
  direction?: string;
  pointCount: number;
  path: [number, number][];
  stops: TransitStop[];
}

export const ROME_METRO_STOPS: Record<'A' | 'B' | 'B1' | 'C', TransitStop[]> = {
  'A': [
    { id: 'RM_METRO_A_1', name: 'Battistini', lat: 41.9064, lng: 12.4149, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_2', name: 'Cornelia', lat: 41.9009, lng: 12.4260, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_3', name: 'Baldo degli Ubaldi', lat: 41.8996, lng: 12.4358, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_4', name: 'Valle Aurelia', lat: 41.9028, lng: 12.4430, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_5', name: 'Cipro', lat: 41.9075, lng: 12.4478, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_6', name: 'Ottaviano - San Pietro', lat: 41.9090, lng: 12.4578, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_7', name: 'Lepanto', lat: 41.9118, lng: 12.4665, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_8', name: 'Flaminio - Piazza del Popolo', lat: 41.9128, lng: 12.4764, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_9', name: 'Spagna', lat: 41.9062, lng: 12.4828, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_10', name: 'Barberini - Fontana di Trevi', lat: 41.9038, lng: 12.4886, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_11', name: 'Repubblica - Teatro dell\'Opera', lat: 41.9015, lng: 12.4957, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_12', name: 'Termini (Metro A/B)', lat: 41.9014, lng: 12.5015, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_13', name: 'Vittorio Emanuele', lat: 41.8943, lng: 12.5048, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_14', name: 'Manzoni - Museo della Liberazione', lat: 41.8899, lng: 12.5065, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_15', name: 'San Giovanni (Metro A/C)', lat: 41.8860, lng: 12.5097, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_16', name: 'Re di Roma', lat: 41.8819, lng: 12.5138, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_17', name: 'Ponte Lungo', lat: 41.8776, lng: 12.5186, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_18', name: 'Furio Camillo', lat: 41.8741, lng: 12.5230, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_19', name: 'Colli Albani', lat: 41.8698, lng: 12.5283, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_20', name: 'Arco di Travertino', lat: 41.8661, lng: 12.5350, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_21', name: 'Porta Furba - Quadraro', lat: 41.8624, lng: 12.5484, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_22', name: 'Numidio Quadrato', lat: 41.8596, lng: 12.5539, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_23', name: 'Lucio Sestio', lat: 41.8564, lng: 12.5587, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_24', name: 'Giulio Agricola', lat: 41.8530, lng: 12.5639, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_25', name: 'Subaugusta', lat: 41.8497, lng: 12.5694, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_26', name: 'Cinecittà', lat: 41.8488, lng: 12.5750, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_A_27', name: 'Anagnina', lat: 41.8427, lng: 12.5862, zoneId: 'Rome', cityName: 'Roma' }
  ],
  'B': [
    { id: 'RM_METRO_B_1', name: 'Laurentina', lat: 41.8272, lng: 12.4808, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_2', name: 'EUR Fermi', lat: 41.8306, lng: 12.4714, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_3', name: 'EUR Palasport', lat: 41.8340, lng: 12.4682, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_4', name: 'EUR Magliana', lat: 41.8392, lng: 12.4636, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_5', name: 'Marconi', lat: 41.8495, lng: 12.4764, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_6', name: 'Basilica San Paolo', lat: 41.8561, lng: 12.4789, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_7', name: 'Garbatella', lat: 41.8667, lng: 12.4836, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_8', name: 'Piramide (Porta S. Paolo)', lat: 41.8756, lng: 12.4817, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_9', name: 'Circo Massimo', lat: 41.8837, lng: 12.4878, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_10', name: 'Colosseo (Colosseum)', lat: 41.8906, lng: 12.4925, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_11', name: 'Cavour', lat: 41.8948, lng: 12.4938, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_12', name: 'Termini (Metro A/B)', lat: 41.9014, lng: 12.5015, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_13', name: 'Castro Pretorio', lat: 41.9063, lng: 12.5061, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_14', name: 'Policlinico', lat: 41.9089, lng: 12.5118, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_15', name: 'Bologna', lat: 41.9135, lng: 12.5218, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_16', name: 'Tiburtina FS', lat: 41.9103, lng: 12.5303, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_17', name: 'Quintiliani', lat: 41.9152, lng: 12.5385, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_18', name: 'Monti Tiburtini', lat: 41.9168, lng: 12.5487, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_19', name: 'Pietralata', lat: 41.9154, lng: 12.5552, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_20', name: 'Santa Maria del Soccorso', lat: 41.9152, lng: 12.5627, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_21', name: 'Ponte Mammolo', lat: 41.9213, lng: 12.5684, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B_22', name: 'Rebibbia', lat: 41.9262, lng: 12.5732, zoneId: 'Rome', cityName: 'Roma' }
  ],
  'B1': [
    { id: 'RM_METRO_B1_1', name: 'Bologna', lat: 41.9135, lng: 12.5218, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B1_2', name: 'Sant\'Agnese/Annibaliano', lat: 41.9239, lng: 12.5135, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B1_3', name: 'Conca d\'Oro', lat: 41.9405, lng: 12.5268, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_B1_4', name: 'Jonio', lat: 41.9467, lng: 12.5278, zoneId: 'Rome', cityName: 'Roma' }
  ],
  'C': [
    { id: 'RM_METRO_C_1', name: 'San Giovanni', lat: 41.8860, lng: 12.5097, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_2', name: 'Lodi', lat: 41.8872, lng: 12.5186, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_3', name: 'Pigneto', lat: 41.8893, lng: 12.5284, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_4', name: 'Malatesta', lat: 41.8906, lng: 12.5385, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_5', name: 'Teano', lat: 41.8908, lng: 12.5489, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_6', name: 'Gardenie', lat: 41.8906, lng: 12.5601, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_7', name: 'Mirti', lat: 41.8837, lng: 12.5647, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_8', name: 'Parco di Centocelle', lat: 41.8741, lng: 12.5684, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_9', name: 'Alessandrino', lat: 41.8722, lng: 12.5786, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_10', name: 'Torre Spaccata', lat: 41.8687, lng: 12.5898, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_11', name: 'Torre Maura', lat: 41.8656, lng: 12.5978, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_12', name: 'Giardinetti', lat: 41.8624, lng: 12.6083, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_13', name: 'Torrenova', lat: 41.8601, lng: 12.6189, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_14', name: 'Torre Angela', lat: 41.8622, lng: 12.6288, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_15', name: 'Torre Gaia', lat: 41.8647, lng: 12.6394, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_16', name: 'Grotte Celoni', lat: 41.8628, lng: 12.6489, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_17', name: 'Due Leoni - Fontana Candida', lat: 41.8622, lng: 12.6583, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_18', name: 'Borghesiana', lat: 41.8633, lng: 12.6689, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_19', name: 'Bolognetta', lat: 41.8644, lng: 12.6792, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_20', name: 'Finocchio', lat: 41.8667, lng: 12.6894, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_21', name: 'Graniti', lat: 41.8692, lng: 12.6983, zoneId: 'Rome', cityName: 'Roma' },
    { id: 'RM_METRO_C_22', name: 'Monte Compatri - Pantano', lat: 41.8719, lng: 12.7083, zoneId: 'Rome', cityName: 'Roma' }
  ]
};

// Rome Key Transit Hubs & Surface Stops
export const ROME_SURFACE_STOPS: TransitStop[] = [
  { id: 'RM_STOP_TERMINI', name: 'Piazza dei Cinquecento (Termini)', lat: 41.9018, lng: 12.5002, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_VENEZIA', name: 'Piazza Venezia', lat: 41.8958, lng: 12.4828, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_ARGENTINA', name: 'Largo di Torre Argentina', lat: 41.8953, lng: 12.4764, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_COLOSSEO', name: 'Piazza del Colosseo', lat: 41.8902, lng: 12.4922, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_SAN_PIETRO', name: 'Piazza Pia / Castel Sant\'Angelo', lat: 41.9033, lng: 12.4636, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_FLAMINIO', name: 'Piazzale Flaminio (Tram 2)', lat: 41.9130, lng: 12.4760, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_MANCINI', name: 'Piazza Mancini (Capolinea Tram/Bus)', lat: 41.9317, lng: 12.4639, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_TRASTEVERE', name: 'Stazione Trastevere (Tram 3/8)', lat: 41.8722, lng: 12.4664, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_CASALETTO', name: 'Casaletto (Tram 8)', lat: 41.8622, lng: 12.4417, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_PORTA_MAGGIORE', name: 'Piazza di Porta Maggiore (Tram Hub)', lat: 41.8911, lng: 12.5186, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_TIBURTINA', name: 'Piazzale Stazione Tiburtina', lat: 41.9100, lng: 12.5310, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_OSTIENSE', name: 'Piazzale dei Partigiani (Ostiense FS)', lat: 41.8711, lng: 12.4844, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_PIRAMIDE', name: 'Piazzale Ostiense / Piramide Cestia', lat: 41.8756, lng: 12.4817, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_CORSO_FRANCIA', name: 'Corso Francia / Vigna Clara', lat: 41.9472, lng: 12.4764, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_EUR_FERMI', name: 'Viale America (EUR Fermi Capolinea)', lat: 41.8306, lng: 12.4714, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_ANAGNINA_BUS', name: 'Stazione Anagnina (Terminal Bus)', lat: 41.8427, lng: 12.5862, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_LAURENTINA_BUS', name: 'Stazione Laurentina (Terminal Bus)', lat: 41.8272, lng: 12.4808, zoneId: 'Rome', cityName: 'Roma' },
  { id: 'RM_STOP_SAN_GIOVANNI', name: 'Porta San Giovanni', lat: 41.8860, lng: 12.5097, zoneId: 'Rome', cityName: 'Roma' }
];

export function toSafeProxyUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/api/') || url.startsWith('data:')) return url;
  return `/api/proxy-image?url=${encodeURIComponent(url)}`;
}

/**
 * Returns detailed specifications for Rome vehicles (ATAC, Roma TPL, Metro, Tram, Filobus)
 */
export function getRomeVehicleSpecs(sideNumber: string, vehicleContext?: any): VehicleSpecs {
  const cleanSide = String(sideNumber || '').trim();
  const num = parseInt(cleanSide.replace(/\D/g, ''), 10) || 0;
  const line = String(vehicleContext?.lineId || vehicleContext?.line || vehicleContext?.routeId || '').toUpperCase().trim();
  const vType = String(vehicleContext?.vehicleType || vehicleContext?.type || '').toLowerCase();
  const ctxCarrier = String(vehicleContext?.carrier || vehicleContext?.operator || vehicleContext?.agencyName || '').trim();

  let brand = 'Menarinibus';
  let model = 'Citymood 12 CNG';
  let year = 2021;
  let length: number | undefined = 12.0;
  let seats = 29;
  let standingPlaces = 76;
  let hasAc = true;
  let hasLowFloor = true;
  let wheelchairsRamp = true;
  let usb = true;
  let driveType = 'Gaz ziemny CNG (Silnik Cursor 8 CNG Euro 6)';
  let type: 'tram' | 'bus' = 'bus';
  let transportationType = 'Autobus miejski';
  let carrier = ctxCarrier || (num >= 9000 || line.startsWith('0') ? 'Roma TPL' : 'ATAC S.p.A. Roma');
  let trivia = 'Nowoczesny niskopodłogowy autobus zasilany sprężonym gazem ziemnym (CNG), będący trzonem ekologicznej floty ATAC w Rzymie.';
  let description = 'Klimatyzowany pojazd miejski z rampą dla osób z niepełnosprawnościami i pokładowym systemem informacji pasażerskiej Roma Mobilità.';
  let photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Menarinibus_Citymood_12_CNG_ATAC_2411.jpg/1280px-Menarinibus_Citymood_12_CNG_ATAC_2411.jpg');
  let photos: Array<{ url: string; copyright?: string }> = [
    { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Menarinibus_Citymood_12_CNG_ATAC_2411.jpg/1280px-Menarinibus_Citymood_12_CNG_ATAC_2411.jpg'), copyright: 'ATAC Roma / Roma Mobilità' }
  ];

  // 1. Metro (Linea A, B, B1, C)
  if (vType === 'metro' || line === 'MA' || line === 'MB' || line === 'MB1' || line === 'MC' || line.startsWith('METRO') || line === 'A' || line === 'B' || line === 'C') {
    transportationType = 'Metropolitana di Roma';
    type = 'tram';
    wheelchairsRamp = true;
    hasLowFloor = true;
    hasAc = true;
    usb = true;
    length = 107.0;
    carrier = 'ATAC S.p.A. (Metropolitana di Roma)';

    if (line === 'MC' || line === 'C') {
      brand = 'Hitachi Rail Italy';
      model = 'Driverless Metro Linea C';
      year = 2015;
      seats = 204;
      standingPlaces = 1000;
      driveType = 'Elektryczny 1500V DC (CBTC w pełni bezzałogowy GoA4)';
      trivia = 'W pełni autonomiczny skład metra poruszający się bez maszynisty po najnowszej linii C, wyposażonej w peronowe drzwi automatyczne.';
      description = 'Skład metra z ciągłym przejściem międzywagonowym i zaawansowanym systemem klimatyzacji.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/AnsaldoBreda_Driverless_Metro_ATAC_Linea_C.jpg/1280px-AnsaldoBreda_Driverless_Metro_ATAC_Linea_C.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/AnsaldoBreda_Driverless_Metro_ATAC_Linea_C.jpg/1280px-AnsaldoBreda_Driverless_Metro_ATAC_Linea_C.jpg'), copyright: 'ATAC Roma / Linea C' }
      ];
    } else {
      brand = 'CAF';
      model = 'S/300 (MA300 / MB400)';
      year = 2005;
      seats = 216;
      standingPlaces = 990;
      driveType = 'Elektryczny 1500V DC (Sieć trakcyjna napowietrzna)';
      trivia = 'Sześcioczłonowy skład metra wyprodukowany w Hiszpanii przez CAF dla rzymskich linii A i B z charakterystycznym opływowym czołem.';
      description = 'Klimatyzowany skład metra z przestronnymi przedsionkami i monitoringiem wizyjnym.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/CAF_MA300_Roma_Termini.jpg/1280px-CAF_MA300_Roma_Termini.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/CAF_MA300_Roma_Termini.jpg/1280px-CAF_MA300_Roma_Termini.jpg'), copyright: 'ATAC Roma / CAF' }
      ];
    }
  }
  // 2. Tramwaje (Linie 2, 3, 5, 8, 14, 19 lub numery 7000-7120, 9101-9255)
  else if (vType === 'tram' || ['2', '3', '5', '8', '14', '19', 'T2', 'T3', 'T5', 'T8', 'T14', 'T19'].includes(line) || (num >= 7000 && num <= 7120) || (num >= 9101 && num <= 9255)) {
    transportationType = 'Tramwaj';
    type = 'tram';
    wheelchairsRamp = true;
    carrier = 'ATAC S.p.A. (Rete Tranviaria di Roma)';

    if (num >= 9101 && num <= 9128) {
      brand = 'Fiat Ferroviaria';
      model = 'Cityway I (Roma 9100)';
      year = 1998;
      length = 31.2;
      seats = 48;
      standingPlaces = 190;
      hasLowFloor = true;
      hasAc = true;
      driveType = 'Elektryczny 600V DC';
      trivia = 'Niskopodłogowy tramwaj przegubowy pierwszej generacji Cityway wyprodukowany dla ATAC w zakładach w Savigliano.';
      description = 'Niskopodłogowy tramwaj miejski ATAC.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Fiat_Cityway_II_Roma_9217.jpg/1280px-Fiat_Cityway_II_Roma_9217.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Fiat_Cityway_II_Roma_9217.jpg/1280px-Fiat_Cityway_II_Roma_9217.jpg'), copyright: 'ATAC Tram / Roma Mobilità' }
      ];
    } else if (num >= 9201 && num <= 9255 || line === '8' || line === '3') {
      brand = 'Fiat Ferroviaria';
      model = 'Cityway II (Roma 9200)';
      year = 2000;
      length = 33.0;
      seats = 54;
      standingPlaces = 230;
      hasLowFloor = true;
      hasAc = true;
      driveType = 'Elektryczny 600V DC';
      trivia = 'Dwukierunkowy, w 100% niskopodłogowy tramwaj przegubowy kursujący m.in. po reprezentacyjnej linii 8 łączącej Casaletto z Piazza Venezia.';
      description = 'Nowoczesny tabor tramwajowy ATAC z ergonomicznymi siedzeniami i systemem zapowiedzi głosowych.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Fiat_Cityway_II_Roma_9217.jpg/1280px-Fiat_Cityway_II_Roma_9217.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Fiat_Cityway_II_Roma_9217.jpg/1280px-Fiat_Cityway_II_Roma_9217.jpg'), copyright: 'ATAC Tram / Roma Mobilità' }
      ];
    } else {
      brand = 'Officine Meccaniche Stanga';
      model = 'TAS Serie 7000 / 7100';
      year = 1950;
      length = 20.5;
      seats = 40;
      standingPlaces = 120;
      hasLowFloor = false;
      hasAc = false;
      driveType = 'Elektryczny 600V DC (Tradycyjny rozruch oporowy / chopper)';
      trivia = 'Kultowy, historyczny tramwaj przegubowy Stanga z lat 50. XX wieku, pieczołowicie zmodernizowany i wciąż kursujący po liniach 5, 14 i 19.';
      description = 'Klasyczny rzymski tramwaj z tradycyjnym wnętrzem, stanowiący żywą legendę transportu wiecznego miasta.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/Tram_Stanga_7009_Roma_Porta_Maggiore.jpg/1280px-Tram_Stanga_7009_Roma_Porta_Maggiore.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/Tram_Stanga_7009_Roma_Porta_Maggiore.jpg/1280px-Tram_Stanga_7009_Roma_Porta_Maggiore.jpg'), copyright: 'ATAC Tram Storico' }
      ];
    }
  }
  // 3. Trolejbusy / Filobus (Linia 74, 60, 90 lub numery 8501-8650)
  else if (line === '74' || (num >= 8501 && num <= 8650) || vType === 'trolleybus') {
    carrier = 'ATAC S.p.A. (Rete Filoviaria)';
    transportationType = 'Trolejbus przegubowy';
    length = 18.0;
    seats = 42;
    standingPlaces = 105;
    hasAc = true;
    hasLowFloor = true;
    if (num >= 8601 && num <= 8650 || line === '74') {
      brand = 'Solaris';
      model = 'Trollino 18 Kiepe';
      year = 2017;
      driveType = 'Trolejbus 750V DC + Baterie trakcyjne LTO do jazdy bez sieci';
      trivia = 'Przegubowy trolejbus Solaris Trollino 18 kursujący po bezkolizyjnym buspasie korytarza transportowego Eur Laurentina - Tor Pagnotta.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/3b/Solaris_Trollino_18_Roma_Laurentina.jpg/1280px-Solaris_Trollino_18_Roma_Laurentina.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/3b/Solaris_Trollino_18_Roma_Laurentina.jpg/1280px-Solaris_Trollino_18_Roma_Laurentina.jpg'), copyright: 'ATAC Filobus' }
      ];
    } else {
      brand = 'BredaMenarinibus';
      model = 'Avancity+ HTB 18';
      year = 2014;
      driveType = 'Trolejbus bimodalny 750V DC / Silnik Diesla Euro 5';
      trivia = 'Przegubowy trolejbus bimodalny BredaMenarinibus Avancity+ obsługujący linie 60 i 90 z doładowywaniem na odcinkach wyposażonych w trakcję.';
    }
  }
  // 4. Mercedes-Benz Citaro C2 Hybrid (0101-0300, 0701-0918, 6000-6183)
  else if ((num >= 101 && num <= 300) || (num >= 701 && num <= 918) || (num >= 6000 && num <= 6183)) {
    brand = 'Mercedes-Benz';
    model = 'Citaro C2 Hybrid';
    year = (num >= 701 && num <= 918) ? 2023 : (num >= 101 && num <= 300 ? 2021 : 2004);
    length = 12.1;
    seats = 31;
    standingPlaces = 75;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Hybrydowy Mild Hybrid (Silnik OM 936 + moduł 48V)';
    trivia = 'Najnowsza generacja hybrydowych Mercedesów Citaro dostarczona dla ATAC w latach 2021-2023 z systemem rekuperacji energii hamowania.';
    photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Mercedes-Benz_Citaro_C2_Hybrid_ATAC_Roma.jpg/1280px-Mercedes-Benz_Citaro_C2_Hybrid_ATAC_Roma.jpg');
    photos = [
      { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Mercedes-Benz_Citaro_C2_Hybrid_ATAC_Roma.jpg/1280px-Mercedes-Benz_Citaro_C2_Hybrid_ATAC_Roma.jpg'), copyright: 'ATAC Roma / Mercedes-Benz' }
    ];
  }
  // 5. Iveco Bus Urbanway 18m (551-590)
  else if (num >= 551 && num <= 590) {
    brand = 'Iveco Bus';
    model = 'Urbanway 18';
    year = num <= 570 ? 2017 : 2021;
    length = 18.0;
    seats = 36;
    standingPlaces = 114;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel (Iveco Cursor 9 Euro 6)';
    trivia = 'Pojemny 18-metrowy autobus przegubowy Iveco Urbanway kursujący na najbardziej obciążonych korytarzach ATAC w Rzymie.';
  }
  // 6. Irisbus Citelis 18m (400-550)
  else if (num >= 400 && num <= 550) {
    brand = 'Irisbus';
    model = 'Citelis 18 EEV';
    year = 2013;
    length = 18.0;
    seats = 38;
    standingPlaces = 110;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel Iveco Cursor 8 EEV';
    trivia = 'Przegubowy autobus miejski Irisbus Citelis 18 napędzany silnikiem Iveco Cursor 8 EEV.';
  }
  // 7. Menarinibus Citymood 10.5m (1301-1320)
  else if (num >= 1301 && num <= 1320) {
    brand = 'Menarinibus';
    model = 'Citymood 10.5 Diesel';
    year = 2019;
    length = 10.6;
    seats = 22;
    standingPlaces = 62;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel (FPT Cursor 8 Euro 6)';
    trivia = 'Zwrotny midibus Menarinibus Citymood o długości 10.5m, stworzony do wąskich rzymskich ulic i tras o średnim natężeniu ruchu.';
  }
  // 8. CAM Autodromo Alè / Rampini (1721-1799)
  else if (num >= 1721 && num <= 1799) {
    brand = 'CAM Autodromo';
    model = 'Alè Minibus';
    year = 2008;
    length = 7.8;
    seats = 14;
    standingPlaces = 30;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel Euro 5';
    trivia = 'Kompaktowy minibus miejski dedykowany do obsługi wąskich, zabytkowych uliczek centrum historycznego Rzymu.';
  }
  // 9. Menarinibus Citymood 12m CNG (2301-2325, 2401-2577)
  else if ((num >= 2301 && num <= 2325) || (num >= 2401 && num <= 2577)) {
    brand = 'Menarinibus';
    model = 'Citymood 12 CNG';
    year = 2020;
    length = 12.0;
    seats = 29;
    standingPlaces = 76;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Gaz ziemny CNG (Silnik Cursor 8 CNG Euro 6)';
    trivia = 'Ekologiczny autobus miejski na sprężony gaz ziemny (CNG), stacjonujący w zajezdni Tor Sapienza w Rzymie.';
    photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Menarinibus_Citymood_12_CNG_ATAC_2411.jpg/1280px-Menarinibus_Citymood_12_CNG_ATAC_2411.jpg');
    photos = [
      { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Menarinibus_Citymood_12_CNG_ATAC_2411.jpg/1280px-Menarinibus_Citymood_12_CNG_ATAC_2411.jpg'), copyright: 'ATAC Roma / Roma Mobilità' }
    ];
  }
  // 10. Menarinibus Citymood 12m Diesel (2101-2241, 2601-2937)
  else if ((num >= 2101 && num <= 2241) || (num >= 2601 && num <= 2937)) {
    brand = 'Menarinibus';
    model = 'Citymood 12 Diesel';
    year = 2019;
    length = 12.0;
    seats = 29;
    standingPlaces = 76;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel (FPT Cursor 8 Euro 6)';
    trivia = 'Standardowy autobus 12-metrowy Menarinibus Citymood zakupiony w ramach wielkiego programu odnowy floty ATAC Roma.';
  }
  // 11. Irisbus Citelis 12m (3001-3200)
  else if (num >= 3001 && num <= 3200) {
    brand = 'Irisbus';
    model = 'Citelis 12 EEV';
    year = 2013;
    length = 12.0;
    seats = 28;
    standingPlaces = 75;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel (Iveco Cursor 8 EEV)';
    trivia = 'Trzyrzędowy autobus miejski Irisbus Citelis 12m eksploatowany na liniach miejskich ATAC.';
  }
  // 12. Iveco Bus Urbanway 12m Diesel (3301-3430, 3471-3485, 3501-3599, 7400-7999)
  else if ((num >= 3301 && num <= 3430) || (num >= 3471 && num <= 3485) || (num >= 3501 && num <= 3599) || (num >= 7400 && num <= 7999)) {
    brand = 'Iveco Bus';
    model = 'Urbanway 12';
    year = (num >= 7400 && num <= 7999) ? 2020 : 2017;
    length = 12.0;
    seats = 28;
    standingPlaces = 77;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel (Iveco Cursor 9 Euro 6)';
    trivia = 'Niskopodłogowy autobus miejski Iveco Urbanway 12 z dynamicznym silnikiem Cursor 9 Euro 6.';
  }
  // 13. Indcar Mobi / Iveco Daily 70C (4501-4550)
  else if (num >= 4501 && num <= 4550) {
    brand = 'Indcar';
    model = 'Mobi City (Iveco Daily 70C)';
    year = 2021;
    length = 8.5;
    seats = 18;
    standingPlaces = 25;
    hasAc = true;
    hasLowFloor = true;
    driveType = 'Diesel (Iveco 3.0 HPT Euro 6)';
    trivia = 'Niewielki autobus klasy midi/mini Indcar Mobi City zbudowany na podwoziu Iveco Daily, obsługujący linie dowozowe i osiedlowe.';
  }
  // 14. Roma TPL (9001-9999 lub linie 0xx)
  else if (num >= 9000 && num <= 9999 || line.startsWith('0')) {
    carrier = 'Roma TPL';
    if (num >= 9801) {
      brand = 'Solaris';
      model = 'Urbino 12';
      year = 2020;
      driveType = 'Diesel (Cummins B6.7 Euro 6)';
      trivia = 'Niskopodłogowy autobus miejski Solaris Urbino 12 eksploatowany przez operatora Roma TPL na liniach peryferyjnych Rzymu.';
    } else if (num >= 9501) {
      brand = 'Iveco Bus';
      model = 'Crossway LE Line 12';
      year = 2018;
      driveType = 'Diesel (Iveco Tector 7 Euro 6)';
      trivia = 'Niskowejściowy autobus Iveco Crossway LE eksploatowany w sieci Roma TPL.';
    } else {
      brand = 'BredaMenarinibus';
      model = 'Vivacity+ 8';
      year = 2016;
      length = 8.0;
      seats = 16;
      standingPlaces = 40;
      driveType = 'Diesel Euro 6';
      trivia = 'Zwrotny midibus BredaMenarinibus Vivacity+ obsługujący linie podmiejskie i lokalne konsorcjum Roma TPL.';
    }
  }

  return {
    sideNumber: cleanSide,
    brand,
    model,
    year,
    carrier,
    length,
    seats,
    standingPlaces,
    hasAc,
    hasLowFloor,
    wheelchairsRamp,
    usb,
    driveType,
    trivia,
    description,
    photo,
    photos,
    type,
    transportationType
  } as VehicleSpecs;
}
