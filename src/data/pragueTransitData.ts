// Prague (PID - Pražská integrovaná doprava) Fleet & Transit Data
import { TransitStop, VehicleSpecs } from './transitData';

export interface PragueRouteShapeResponse {
  success: boolean;
  lineId: string;
  shapeId?: string;
  direction?: string;
  pointCount: number;
  path: [number, number][];
  stops: TransitStop[];
}

export const PRAGUE_METRO_STOPS: Record<'A' | 'B' | 'C', TransitStop[]> = {
  'A': [
    { id: 'PRG_METRO_A_1', name: 'Nemocnice Motol', lat: 50.0754, lng: 14.3414, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_2', name: 'Petřiny', lat: 50.0863, lng: 14.3601, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_3', name: 'Nádraží Veleslavín', lat: 50.0963, lng: 14.3606, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_4', name: 'Bořislavka', lat: 50.0998, lng: 14.3732, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_5', name: 'Dejvická', lat: 50.1005, lng: 14.3934, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_6', name: 'Hradčanská', lat: 50.0964, lng: 14.4048, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_7', name: 'Malostranská', lat: 50.0903, lng: 14.4093, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_8', name: 'Staroměstská', lat: 50.0881, lng: 14.4173, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_9', name: 'Můstek', lat: 50.0833, lng: 14.4239, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_10', name: 'Muzeum', lat: 50.0792, lng: 14.4307, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_11', name: 'Náměstí Míru', lat: 50.0753, lng: 14.4373, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_12', name: 'Jiřího z Poděbrad', lat: 50.0778, lng: 14.4509, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_13', name: 'Flora', lat: 50.0776, lng: 14.4616, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_14', name: 'Želivského', lat: 50.0782, lng: 14.4746, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_15', name: 'Strašnická', lat: 50.0743, lng: 14.4913, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_16', name: 'Skalka', lat: 50.0683, lng: 14.5085, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_A_17', name: 'Depo Hostivař', lat: 50.0763, lng: 14.5159, zoneId: 'P', cityName: 'Praha' }
  ],
  'B': [
    { id: 'PRG_METRO_B_1', name: 'Zličín', lat: 50.0401, lng: 14.2907, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_2', name: 'Stodůlky', lat: 50.0471, lng: 14.3061, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_3', name: 'Luka', lat: 50.0458, lng: 14.3216, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_4', name: 'Lužiny', lat: 50.0455, lng: 14.3328, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_5', name: 'Hůrka', lat: 50.0504, lng: 14.3429, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_6', name: 'Nové Butovice', lat: 50.0514, lng: 14.3524, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_7', name: 'Jinonice', lat: 50.0543, lng: 14.3701, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_8', name: 'Radlická', lat: 50.0577, lng: 14.3888, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_9', name: 'Smíchovské nádraží', lat: 50.0628, lng: 14.4087, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_10', name: 'Anděl', lat: 50.0713, lng: 14.4042, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_11', name: 'Karlovo náměstí', lat: 50.0754, lng: 14.4180, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_12', name: 'Národní třída', lat: 50.0818, lng: 14.4190, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_13', name: 'Můstek', lat: 50.0843, lng: 14.4235, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_14', name: 'Náměstí Republiky', lat: 50.0883, lng: 14.4305, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_15', name: 'Florenc', lat: 50.0903, lng: 14.4384, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_16', name: 'Křižíkova', lat: 50.0926, lng: 14.4526, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_17', name: 'Invalidovna', lat: 50.0965, lng: 14.4646, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_18', name: 'Palmovka', lat: 50.1009, lng: 14.4751, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_19', name: 'Českomoravská', lat: 50.1077, lng: 14.4925, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_20', name: 'Vysočanská', lat: 50.1114, lng: 14.5029, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_21', name: 'Kolbenova', lat: 50.1107, lng: 14.5157, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_22', name: 'Hloubětín', lat: 50.1066, lng: 14.5376, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_23', name: 'Rajská zahrada', lat: 50.1064, lng: 14.5574, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_B_24', name: 'Černý Most', lat: 50.1084, lng: 14.5779, zoneId: 'P', cityName: 'Praha' }
  ],
  'C': [
    { id: 'PRG_METRO_C_1', name: 'Letňany', lat: 50.1264, lng: 14.5156, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_2', name: 'Prosek', lat: 50.1192, lng: 14.4996, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_3', name: 'Střížkov', lat: 50.1246, lng: 14.4891, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_4', name: 'Ládví', lat: 50.1272, lng: 14.4695, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_5', name: 'Kobylisy', lat: 50.1232, lng: 14.4539, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_6', name: 'Nádraží Holešovice', lat: 50.1097, lng: 14.4402, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_7', name: 'Vltavská', lat: 50.0997, lng: 14.4397, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_8', name: 'Florenc', lat: 50.0903, lng: 14.4384, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_9', name: 'Hlavní nádraží', lat: 50.0833, lng: 14.4353, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_10', name: 'Muzeum', lat: 50.0792, lng: 14.4307, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_11', name: 'I. P. Pavlova', lat: 50.0754, lng: 14.4301, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_12', name: 'Vyšehrad', lat: 50.0628, lng: 14.4306, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_13', name: 'Pražského povstání', lat: 50.0561, lng: 14.4389, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_14', name: 'Pankrác', lat: 50.0504, lng: 14.4402, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_15', name: 'Budějovická', lat: 50.0444, lng: 14.4447, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_16', name: 'Kačerov', lat: 50.0322, lng: 14.4599, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_17', name: 'Roztyly', lat: 50.0381, lng: 14.4764, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_18', name: 'Chodov', lat: 50.0315, lng: 14.4912, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_19', name: 'Opatov', lat: 50.0287, lng: 14.5135, zoneId: 'P', cityName: 'Praha' },
    { id: 'PRG_METRO_C_20', name: 'Háje', lat: 50.0309, lng: 14.5359, zoneId: 'P', cityName: 'Praha' }
  ]
};

export function toSafeProxyUrl(url: string, width = 1200): string {
  if (!url) return '';
  if (url.startsWith('/api/') || url.startsWith('data:')) return url;
  return `/api/proxy-image?url=${encodeURIComponent(url)}`;
}

export function getPragueVehicleSpecs(sideNumber: string, vehicleContext?: any): VehicleSpecs {
  const cleanSide = String(sideNumber || '').replace(/[^0-9]/g, '');
  const num = parseInt(cleanSide, 10);
  const line = String(vehicleContext?.lineId || vehicleContext?.line || vehicleContext?.routeId || '').replace(/^L/i, '').replace(/^PID_/i, '').toUpperCase().trim();
  const vType = String(vehicleContext?.vehicleType || vehicleContext?.type || '').toLowerCase();
  const ctxCarrier = String(vehicleContext?.carrier || vehicleContext?.operator || vehicleContext?.agencyName || 'Dopravní podnik hl. m. Prahy').trim();

  let brand = 'Škoda Transportation';
  let model = '15T ForCity Alfa';
  let year = 2017;
  let length: number | undefined = 31.4;
  let seats = 61;
  let standingPlaces = 239;
  let hasAc = true;
  let hasLowFloor = true;
  let wheelchairsRamp = true;
  let usb = true;
  let driveType = 'Elektryczny 750V DC (16x silnik synchroniczny z magnesami trwałymi)';
  let type: 'tram' | 'bus' = 'tram';
  let transportationType = 'Tramwaj';
  let carrier = ctxCarrier;
  let trivia = 'Flagowy, 100% niskopodłogowy tramwaj stolicy Czech ze skrętnymi wózkami pod przegubami, zaprojektowany przez wybitnego architekta Patrika Kotasa.';
  let description = 'W pełni klimatyzowany pojazd z drewnianymi lub plastikowymi siedzeniami i nowoczesnym systemem informacji pasażerskiej PID.';
  let photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Praha%2C_%C5%A0koda_15T_%2801%29.jpg/1280px-Praha%2C_%C5%A0koda_15T_%2801%29.jpg');
  let photos: Array<{ url: string; copyright?: string }> = [
    { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Praha%2C_%C5%A0koda_15T_%2801%29.jpg/1280px-Praha%2C_%C5%A0koda_15T_%2801%29.jpg'), copyright: 'DPP / Wikimedia Commons (Aktron)' },
    { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Praha%2C_N%C3%A1dra%C5%BE%C3%AD_Hole%C5%A1ovice%2C_interi%C3%A9r_tramvaje_%C5%A0koda_15T.jpg/1280px-Praha%2C_N%C3%A1dra%C5%BE%C3%AD_Hole%C5%A1ovice%2C_interi%C3%A9r_tramvaje_%C5%A0koda_15T.jpg'), copyright: 'DPP / Wnętrze pojazdu' }
  ];

  // 1. Metro (Linie A, B, C)
  if (vType === 'metro' || line === 'A' || line === 'B' || line === 'C') {
    transportationType = 'Metro';
    type = 'tram';
    wheelchairsRamp = true;
    hasLowFloor = true;
    hasAc = true;
    usb = true;
    length = 96.6;
    carrier = 'Dopravní podnik hl. m. Prahy, a.s. (DPP Metro)';
    if (line === 'C') {
      brand = 'Siemens / Škoda / ČKD';
      model = 'M1 (Linia C)';
      year = 2005;
      seats = 224;
      standingPlaces = 1240;
      driveType = 'Elektryczny 750V DC (trzecia szyna, falowniki IGBT)';
      trivia = 'W pełni zautomatyzowany 5-członowy skład metra M1 obsługujący linię C z francuskim systemem sterowania ruchem Matra PA 135.';
      description = 'Nowoczesny tabor metra praskiego z szerokimi drzwiami odskokowo-przesuwnymi i strefami dla wózków inwalidzkich.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Souprava_metra_M1_ve_stanici_Kobylisy.jpg/1280px-Souprava_metra_M1_ve_stanici_Kobylisy.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Souprava_metra_M1_ve_stanici_Kobylisy.jpg/1280px-Souprava_metra_M1_ve_stanici_Kobylisy.jpg'), copyright: 'DPP Metro / Wikimedia' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Praha%2C_Metro_81-71M_na_M%C5%AFstku.jpg/1280px-Praha%2C_Metro_81-71M_na_M%C5%AFstku.jpg'), copyright: 'DPP / Peron stacji' }
      ];
    } else {
      brand = 'Škoda Transportation';
      model = `81-71M (Linia ${line || 'A/B'})`;
      year = 2002;
      seats = 212;
      standingPlaces = 1250;
      driveType = 'Elektryczny IGBT 750V DC (trzecia szyna)';
      trivia = 'Głęboka modernizacja legendarnych składów serii 81-71 przeprowadzona przez zakłady Škoda w Pilźnie dla linii A i B.';
      description = 'Skład 5-wagonowy wyposażony w mikroprocesorowy system sterowania oraz nowoczesne oświetlenie LED.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Praha%2C_Metro_81-71M_na_M%C5%AFstku.jpg/1280px-Praha%2C_Metro_81-71M_na_M%C5%AFstku.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Praha%2C_Metro_81-71M_na_M%C5%AFstku.jpg/1280px-Praha%2C_Metro_81-71M_na_M%C5%AFstku.jpg'), copyright: 'DPP Metro / Wikimedia' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Souprava_metra_M1_ve_stanici_Kobylisy.jpg/1280px-Souprava_metra_M1_ve_stanici_Kobylisy.jpg'), copyright: 'DPP Metro / Wnętrze' }
      ];
    }
  }
  // 2. Trolejbusy (Linia 58, 59 Lotnisko i inne)
  else if (vType === 'trolleybus' || line === '58' || line === '59') {
    type = 'bus';
    transportationType = 'Trolejbus';
    carrier = 'Dopravní podnik hl. m. Prahy, a.s.';
    if (line === '59') {
      brand = 'Škoda Electric / Solaris';
      model = '24m Trollino (Vinci Airport Express)';
      year = 2024;
      length = 24.7;
      seats = 54;
      standingPlaces = 125;
      hasAc = true;
      hasLowFloor = true;
      wheelchairsRamp = true;
      usb = true;
      driveType = 'Elektryczny hybrydowo-bateryjny (2 silniki trakcyjne, baterie trakcyjne)';
      trivia = 'Dwuprzegubowy 24-metrowy mega-trolejbus kursujący bezpośrednio ze stacji metra Nádraží Veleslavín na Lotnisko Václava Havla (zastąpił linię 119).';
      description = 'Trzyczłonowy gigant z klimatyzacją całej przestrzeni pasażerskiej, ładowarkami USB i dużymi regałami na walizki lotniskowe.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg/1280px-%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg/1280px-%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg'), copyright: 'PID Praha / DPP' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg/1280px-Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg'), copyright: 'DPP / Trasa na lotnisko' }
      ];
    } else {
      brand = 'Škoda / SOR';
      model = '36Tr TNS 18';
      year = 2023;
      length = 18.75;
      seats = 41;
      standingPlaces = 95;
      hasAc = true;
      hasLowFloor = true;
      wheelchairsRamp = true;
      usb = true;
      driveType = 'Elektryczny bateryjno-trakcyjny';
      trivia = 'Nowoczesny trolejbus przegubowy zasilany z sieci trakcyjnej oraz akumulatorów trakcyjnych na odcinkach bez drutów.';
      description = 'W pełni niskopodłogowy trolejbus obsługujący nowo zelektryfikowane linie praskiej sieci.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg/1280px-%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg/1280px-%C5%A0koda-Solaris_24m_na_lince_59_%28Praha%29.jpg'), copyright: 'DPP Praha' }
      ];
    }
  }
  // 3. Trains (Esko PID)
  else if (vType === 'train' || line.startsWith('S') || line.startsWith('R') || ctxCarrier.toLowerCase().includes('dráh') || ctxCarrier.toLowerCase().includes('čd')) {
    type = 'bus'; // mapped for internal icon
    transportationType = 'Pociąg';
    carrier = ctxCarrier || 'České dráhy, a.s.';
    brand = 'Škoda Vagonka';
    model = 'CityElefant (seria 471)';
    year = 2012;
    length = 79.2;
    seats = 310;
    standingPlaces = 330;
    hasAc = true;
    hasLowFloor = true;
    wheelchairsRamp = true;
    usb = true;
    driveType = 'Elektryczny 3kV DC (2000 kW)';
    trivia = 'Dwupiętrowy elektryczny zespół trakcyjny stanowiący kręgosłup praskiej kolei aglomeracyjnej Esko (linie S).';
    description = 'Klimatyzowany, piętrowy pociąg podmiejski z przedziałami 1. i 2. klasy oraz miejscami na rowery.';
    photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/Praha_hlavn%C3%AD_n%C3%A1dra%C5%BE%C3%AD%2C_CityElefant_471.jpg/1280px-Praha_hlavn%C3%AD_n%C3%A1dra%C5%BE%C3%AD%2C_CityElefant_471.jpg');
    photos = [
      { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/Praha_hlavn%C3%AD_n%C3%A1dra%C5%BE%C3%AD%2C_CityElefant_471.jpg/1280px-Praha_hlavn%C3%AD_n%C3%A1dra%C5%BE%C3%AD%2C_CityElefant_471.jpg'), copyright: 'ČD / Esko PID Praha' }
    ];
  }
  // 4. Trams (DPP Tramvaje)
  else if (vType === 'tram' || (!isNaN(num) && num >= 7000 && num <= 9999 && vType !== 'bus') || (line && /^[1-9][0-9]?$/.test(line) && parseInt(line, 10) <= 40)) {
    type = 'tram';
    transportationType = 'Tramwaj';
    carrier = 'Dopravní podnik hl. m. Prahy, a.s.';
    
    if (!isNaN(num) && num >= 9201 && num <= 9450) {
      brand = 'Škoda Transportation';
      model = '15T ForCity Alfa';
      year = num > 9330 ? 2017 : 2013;
      hasAc = num > 9330;
      length = 31.4;
      seats = 61;
      standingPlaces = 239;
      driveType = 'Elektryczny 750V DC (16x silnik synchroniczny)';
      trivia = 'Najnowocześniejszy 100% niskopodłogowy tramwaj w Pradze, wyposażony w skrętne wózki i nowoczesny design Patrika Kotasa.';
      description = 'Pojazd z klimatyzacją, drewnianymi fotelami, Wi-Fi oraz biletomatami bezgotówkowymi.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Praha%2C_%C5%A0koda_15T_%2801%29.jpg/1280px-Praha%2C_%C5%A0koda_15T_%2801%29.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Praha%2C_%C5%A0koda_15T_%2801%29.jpg/1280px-Praha%2C_%C5%A0koda_15T_%2801%29.jpg'), copyright: 'DPP / Wikimedia Commons' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Praha%2C_N%C3%A1dra%C5%BE%C3%AD_Hole%C5%A1ovice%2C_interi%C3%A9r_tramvaje_%C5%A0koda_15T.jpg/1280px-Praha%2C_N%C3%A1dra%C5%BE%C3%AD_Hole%C5%A1ovice%2C_interi%C3%A9r_tramvaje_%C5%A0koda_15T.jpg'), copyright: 'DPP / Wnętrze' }
      ];
    } else if (!isNaN(num) && num >= 9111 && num <= 9170) {
      brand = 'Škoda / Porsche Design';
      model = '14T Elektra';
      year = 2006;
      length = 30.25;
      seats = 69;
      standingPlaces = 210;
      hasLowFloor = true;
      driveType = 'Elektryczny IGBT 750V DC';
      trivia = 'Pięcioczłonowy tramwaj zaprojektowany przez prestiżowe studio Porsche Design z charakterystycznym czołem.';
      description = 'Częściowo niskopodłogowy tramwaj z wydzieloną przestrzenią dla wózków.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Praha%2C_%C5%A0koda_14T_na_V%C3%BDstavi%C5%A1ti.jpg/1280px-Praha%2C_%C5%A0koda_14T_na_V%C3%BDstavi%C5%A1ti.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Praha%2C_%C5%A0koda_14T_na_V%C3%BDstavi%C5%A1ti.jpg/1280px-Praha%2C_%C5%A0koda_14T_na_V%C3%BDstavi%C5%A1ti.jpg'), copyright: 'DPP / Porsche Design' }
      ];
    } else if (!isNaN(num) && num >= 8001 && num <= 8599) {
      const isPlf = num >= 8251 && num <= 8299;
      brand = 'ČKD Tatra / DPP';
      model = isPlf ? 'T3R.PLF (Wanna)' : 'T3R.P';
      year = 2004;
      length = 15.1;
      seats = 23;
      standingPlaces = 87;
      hasLowFloor = isPlf;
      driveType = 'Elektryczny TV Progress (4x silnik)';
      trivia = 'Zmodernizowana praska legenda Tatra T3 – absolutna ikona komunikacji miejskiej stolicy Czech.';
      description = isPlf ? 'Wersja z obniżoną częścią środkową ułatwiającą wsiadanie pasażerom o ograniczonej mobilności.' : 'Klasyczny tramwaj z unowocześnionym napędem impulsowym TV Progress.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Praha%2C_Tatra_T3R.P_na_lince_22.jpg/1280px-Praha%2C_Tatra_T3R.P_na_lince_22.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Praha%2C_Tatra_T3R.P_na_lince_22.jpg/1280px-Praha%2C_Tatra_T3R.P_na_lince_22.jpg'), copyright: 'DPP / Wikimedia Commons' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Tatra_T3R.PLF_interier.jpg/1280px-Tatra_T3R.PLF_interier.jpg'), copyright: 'DPP / Wnętrze' }
      ];
    } else if (!isNaN(num) && num >= 9051 && num <= 9100) {
      brand = 'ČKD Tatra / Pars nova';
      model = 'KT8D5.RN2P';
      year = 2005;
      length = 30.3;
      seats = 54;
      standingPlaces = 177;
      hasLowFloor = true;
      driveType = 'Elektryczny dwukierunkowy TV Progress';
      trivia = 'Dwukierunkowy 3-członowy tramwaj z niskopodłogowym członem środkowym, niezastąpiony podczas remontów bez pętli manewrowych.';
      description = 'Przegubowy tramwaj o dużej pojemności z dwiema kabinami motorniczego.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Praha%2C_Tatra_T3R.P_na_lince_22.jpg/1280px-Praha%2C_Tatra_T3R.P_na_lince_22.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Praha%2C_Tatra_T3R.P_na_lince_22.jpg/1280px-Praha%2C_Tatra_T3R.P_na_lince_22.jpg'), copyright: 'DPP' }
      ];
    } else {
      // General Prague Tram default
      brand = 'Škoda Transportation';
      model = '15T ForCity Alfa';
      year = 2016;
      length = 31.4;
      seats = 61;
      standingPlaces = 239;
      hasAc = true;
      hasLowFloor = true;
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Praha%2C_%C5%A0koda_15T_%2801%29.jpg/1280px-Praha%2C_%C5%A0koda_15T_%2801%29.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Praha%2C_%C5%A0koda_15T_%2801%29.jpg/1280px-Praha%2C_%C5%A0koda_15T_%2801%29.jpg'), copyright: 'DPP / Wikimedia' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Praha%2C_Tatra_T3R.P_na_lince_22.jpg/1280px-Praha%2C_Tatra_T3R.P_na_lince_22.jpg'), copyright: 'DPP / Tramwaje Praskie' }
      ];
    }
  }
  // 5. Buses (Autobusy PID)
  else {
    type = 'bus';
    transportationType = 'Autobus';
    hasAc = true;
    hasLowFloor = true;
    wheelchairsRamp = true;
    usb = true;

    if (!isNaN(num) && num >= 6001 && num <= 6999) {
      brand = 'SOR Libchavy';
      model = 'NB 18 City';
      year = 2018;
      length = 18.75;
      seats = 42;
      standingPlaces = 102;
      driveType = 'Diesel Iveco Cursor 9 Euro 6';
      trivia = 'Przegubowy autobus miejski stanowiący trzon autobusowej floty Pragi z charakterystycznym układem pięciu par drzwi.';
      description = 'Pojazd z klimatyzacją, zapowiedziami głosowymi i przyciskami "Stop" w systemie PID.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg/1280px-Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg/1280px-Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg'), copyright: 'DPP / PID Praha' }
      ];
    } else if (!isNaN(num) && num >= 5001 && num <= 5999) {
      brand = 'Solaris Bus & Coach';
      model = 'Urbino 18 IV';
      year = 2021;
      length = 18.0;
      seats = 40;
      standingPlaces = 100;
      driveType = 'Diesel DAF MX-11 Euro 6';
      trivia = 'Nowoczesny niskopodłogowy autobus przegubowy IV generacji w nowym malowaniu PID z pionowymi pasami.';
      description = 'Cichy i ekologiczny pojazd spełniający rygorystyczne normy emisji spalin Euro 6D.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg/1280px-Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg/1280px-Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg'), copyright: 'PID Praha' }
      ];
    } else if (!isNaN(num) && num >= 3001 && num <= 3999) {
      brand = 'SOR Libchavy';
      model = 'NB 12 City';
      year = 2017;
      length = 12.18;
      seats = 28;
      standingPlaces = 74;
      driveType = 'Diesel Iveco Tector Euro 6';
      trivia = 'Standardowy autobus miejski o unikalnym układzie 4 par drzwi ułatwiającym szybką wymianę pasażerów na zatłoczonych przystankach.';
      description = 'Ekonomiczny, w 100% niskopodłogowy autobus z rampą odkładaną ręcznie dla wózków.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg/1280px-Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg/1280px-Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg'), copyright: 'DPP Praha' }
      ];
    } else if (!isNaN(num) && num >= 4001 && num <= 4999) {
      brand = 'Iveco Bus';
      model = 'Urbanway 12M';
      year = 2019;
      length = 12.0;
      seats = 29;
      standingPlaces = 75;
      driveType = 'Diesel Iveco Tector 7 Euro 6';
      trivia = 'Wygodny autobus miejski z obniżoną podłogą i cichym układem napędowym.';
      description = 'Pojazd z klimatyzacją, zapowiedziami przystanków i gniazdami ładowania USB.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg/1280px-Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg/1280px-Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg'), copyright: 'PID Praha' }
      ];
    } else {
      // General Bus fallback
      brand = 'SOR / Solaris';
      model = 'NB 18 / Urbino 18';
      year = 2020;
      length = 18.0;
      seats = 38;
      standingPlaces = 98;
      driveType = 'Diesel Euro 6 / Mild Hybrid';
      trivia = 'Autobus miejski praskiego systemu PID (Pražská integrovaná doprava).';
      description = 'Klimatyzowany, niskopodłogowy autobus miejski wyposażony w system lokalizacji GPS i biletomaty pokładowe.';
      photo = toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg/1280px-Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg');
      photos = [
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg/1280px-Praha%2C_Ka%C4%8Derov%2C_SOR_NB_18.jpg'), copyright: 'PID Praha / DPP' },
        { url: toSafeProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg/1280px-Praha%2C_Leti%C5%A1t%C4%9B_V%C3%A1clava_Havla%2C_Solaris_Urbino_18_PID.jpg'), copyright: 'PID Praha' }
      ];
    }
  }

  return {
    sideNumber: sideNumber || cleanSide || 'PID',
    type,
    brand,
    model,
    year,
    hasAc,
    hasLowFloor,
    wheelchairsRamp,
    usb,
    length,
    seats,
    standingPlaces,
    driveType,
    status: 'online',
    carrier,
    transportationType,
    trivia,
    description,
    photo,
    photos
  };
}
