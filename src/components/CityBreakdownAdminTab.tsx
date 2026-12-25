import React, { useState, useMemo } from 'react';
import { 
  Building2, MapPin, Bus, Train, RefreshCw, Search, ChevronRight, ExternalLink, 
  Info, Shield, Zap, Sparkles, Navigation, Layers, Users, Clock, AlertCircle, ArrowUpRight
} from 'lucide-react';
import { Vehicle, TransitStop } from '../data/transitData';

interface CityBreakdownAdminTabProps {
  isLight: boolean;
  language?: 'pl' | 'en' | 'cs';
  vehicles: Vehicle[];
  onNavigateToMap?: () => void;
  onSelectLine?: (lineId: string | null) => void;
  onSelectVehicleId?: (vehicleId: string | null) => void;
}

interface LineInfo {
  id: string;
  name: string;
  type: 'tram' | 'bus' | 'trolley' | 'night' | 'train';
  city: 'praha' | 'ostrava' | 'rome' | 'milano' | 'vienna';
  operator: string;
  depot?: string;
  routeDesc: string;
  vehicleTypeDesc?: string;
}

// Master breakdown of lines by foreign international cities and operators
const InternationalLinesData: LineInfo[] = [
  // Praha - Metro & Tramwaje & Autobusy (PID / DPP)
  { id: 'PID_A', name: 'A', type: 'train', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Depo Hostivař', routeDesc: 'Nemocnice Motol - Depo Hostivař (Metro A)' },
  { id: 'PID_B', name: 'B', type: 'train', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Depo Zličín', routeDesc: 'Zličín - Černý Most (Metro B)' },
  { id: 'PID_C', name: 'C', type: 'train', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Depo Kačerov', routeDesc: 'Háje - Letňany (Metro C)' },
  { id: 'PID_9', name: '9', type: 'tram', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Motol / Žižkov', routeDesc: 'Sídliště Řepy - Spojovací' },
  { id: 'PID_17', name: '17', type: 'tram', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Kobylisy / Pankrác', routeDesc: 'Vozovna Kobylisy - Levského' },
  { id: 'PID_22', name: '22', type: 'tram', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Vokovice / Strašnice', routeDesc: 'Bílá Hora - Nádraží Hostivař' },
  { id: 'PID_58', name: '58', type: 'trolley', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Klíčov', routeDesc: 'Palmovka - Čakovice (Trolejbus)' },
  { id: 'PID_59', name: '59', type: 'trolley', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Řepy', routeDesc: 'Nádraží Veleslavín - Letiště Václava Havla' },
  { id: 'PID_100', name: '100', type: 'bus', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Řepy', routeDesc: 'Zličín - Letiště Václava Havla' },
  { id: 'PID_119', name: '119', type: 'bus', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Veleslavín', routeDesc: 'Nádraží Veleslavín - Letiště' },
  { id: 'PID_136', name: '136', type: 'bus', city: 'praha', operator: 'DPP Praha (PID)', depot: 'Kačerov', routeDesc: 'Sídliště Čakovice - Jižní Město' },

  // Ostrava - DPO
  { id: 'DPO_1', name: '1', type: 'tram', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Poruba', routeDesc: 'Hlavní nádraží - Dubina' },
  { id: 'DPO_2', name: '2', type: 'tram', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Křivá', routeDesc: 'Hlavní nádraží - Výškovice' },
  { id: 'DPO_4', name: '4', type: 'tram', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Poruba', routeDesc: 'Martinov - Nová huť jižní brána' },
  { id: 'DPO_8', name: '8', type: 'tram', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Poruba', routeDesc: 'Vřesinská - Hlavní nádraží' },
  { id: 'DPO_101', name: '101', type: 'trolley', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Sokolská', routeDesc: 'Hlavní nádraží - Hranečník' },
  { id: 'DPO_104', name: '104', type: 'trolley', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Sokolská', routeDesc: 'Náměstí Republiky - Michálkovice' },
  { id: 'DPO_24', name: '24', type: 'bus', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Hranečník', routeDesc: 'Konzervatoř - Šenov náměstí' },
  { id: 'DPO_48', name: '48', type: 'bus', city: 'ostrava', operator: 'DPO Ostrava', depot: 'Poruba', routeDesc: 'Hrabová zóna jih - Poruba Opavská' },

  // Roma - ATAC & Roma TPL
  { id: 'ATAC_MA', name: 'Metro A', type: 'train', city: 'rome', operator: 'ATAC Roma', depot: 'Osteria del Curato', routeDesc: 'Battistini - Anagnina' },
  { id: 'ATAC_MB', name: 'Metro B', type: 'train', city: 'rome', operator: 'ATAC Roma', depot: 'Magliana', routeDesc: 'Laurentina - Rebibbia / Jonio' },
  { id: 'ATAC_MC', name: 'Metro C', type: 'train', city: 'rome', operator: 'ATAC Roma', depot: 'Graniti', routeDesc: 'San Giovanni - Monte Compatri / Pantano' },
  { id: 'ATAC_3', name: '3', type: 'tram', city: 'rome', operator: 'ATAC Roma', depot: 'Porta Maggiore', routeDesc: 'Valle Giulia - Stazione Trastevere' },
  { id: 'ATAC_8', name: '8', type: 'tram', city: 'rome', operator: 'ATAC Roma', depot: 'Porta Maggiore', routeDesc: 'Piazza Venezia - Casaletto' },
  { id: 'ATAC_14', name: '14', type: 'tram', city: 'rome', operator: 'ATAC Roma', depot: 'Porta Maggiore', routeDesc: 'Termini - Togliatti' },
  { id: 'ATAC_64', name: '64', type: 'bus', city: 'rome', operator: 'ATAC Roma', depot: 'Trastevere', routeDesc: 'Stazione Termini - Stazione San Pietro' },
  { id: 'ATAC_40', name: '40', type: 'bus', city: 'rome', operator: 'ATAC Roma', depot: 'Termini', routeDesc: 'Termini - Piazza Pia (Express)' },
  { id: 'ATAC_492', name: '492', type: 'bus', city: 'rome', operator: 'ATAC Roma', depot: 'Portonaccio', routeDesc: 'Stazione Tiburtina - Stazione Cipro' },

  // Milano - ATM
  { id: 'ATM_M1', name: 'M1', type: 'train', city: 'milano', operator: 'ATM Milano', depot: 'Precotto', routeDesc: 'Sesto 1° Maggio FS - Rho Fiera / Bisceglie' },
  { id: 'ATM_M2', name: 'M2', type: 'train', city: 'milano', operator: 'ATM Milano', depot: 'Famagosta / Gorgonzola', routeDesc: 'Assago / Abbiategrasso - Gessate / Cologno Nord' },
  { id: 'ATM_M3', name: 'M3', type: 'train', city: 'milano', operator: 'ATM Milano', depot: 'San Donato', routeDesc: 'San Donato - Comasina' },
  { id: 'ATM_M4', name: 'M4', type: 'train', city: 'milano', operator: 'ATM Milano', depot: 'Linate', routeDesc: 'Linate Aeroporto - San Cristoforo FS' },
  { id: 'ATM_M5', name: 'M5', type: 'train', city: 'milano', operator: 'ATM Milano', depot: 'Bignami', routeDesc: 'Bignami - San Siro Stadio' },
  { id: 'ATM_9', name: '9', type: 'tram', city: 'milano', operator: 'ATM Milano', depot: 'Ticinese', routeDesc: 'Stazione Centrale FS - Porta Genova FS' },
  { id: 'ATM_14', name: '14', type: 'tram', city: 'milano', operator: 'ATM Milano', depot: 'Baggio', routeDesc: 'Cim. Maggiore - Lorenteggio' },
  { id: 'ATM_90', name: '90', type: 'trolley', city: 'milano', operator: 'ATM Milano', depot: 'Molise', routeDesc: 'Circolare Destra (Filovia)' },
  { id: 'ATM_91', name: '91', type: 'trolley', city: 'milano', operator: 'ATM Milano', depot: 'Novara', routeDesc: 'Circolare Sinistra (Filovia)' },
  { id: 'ATM_73', name: '73', type: 'bus', city: 'milano', operator: 'ATM Milano', depot: 'Palmanova', routeDesc: 'Duomo M1 M3 - Linate Aeroporto' },

  // Vienna - Wiener Linien
  { id: 'WL_U1', name: 'U1', type: 'train', city: 'vienna', operator: 'Wiener Linien', depot: 'Leopoldau', routeDesc: 'Oberlaa - Leopoldau' },
  { id: 'WL_U2', name: 'U2', type: 'train', city: 'vienna', operator: 'Wiener Linien', depot: 'Erdberg', routeDesc: 'Karlsplatz - Seestadt' },
  { id: 'WL_U3', name: 'U3', type: 'train', city: 'vienna', operator: 'Wiener Linien', depot: 'Erdberg', routeDesc: 'Ottakring - Simmering' },
  { id: 'WL_U4', name: 'U4', type: 'train', city: 'vienna', operator: 'Wiener Linien', depot: 'Wasserleitungswiese', routeDesc: 'Hütteldorf - Heiligenstadt' },
  { id: 'WL_U6', name: 'U6', type: 'train', city: 'vienna', operator: 'Wiener Linien', depot: 'Rößlergasse', routeDesc: 'Siebenhirten - Floridsdorf' },
  { id: 'WL_D', name: 'D', type: 'tram', city: 'vienna', operator: 'Wiener Linien', depot: 'Favoriten', routeDesc: 'Absberggasse - Nußdorf' },
  { id: 'WL_1', name: '1', type: 'tram', city: 'vienna', operator: 'Wiener Linien', depot: 'Gürtel', routeDesc: 'Stefan-Fadinger-Platz - Prater Hauptallee' },
  { id: 'WL_13A', name: '13A', type: 'bus', city: 'vienna', operator: 'Wiener Linien', depot: 'Spetterbrücke', routeDesc: 'Hauptbahnhof - Alser Straße' }
];

export const CityBreakdownAdminTab: React.FC<CityBreakdownAdminTabProps> = ({
  isLight,
  language = 'pl',
  vehicles,
  onNavigateToMap,
  onSelectLine,
  onSelectVehicleId
}) => {
  const [selectedCity, setSelectedCity] = useState<'all' | 'praha' | 'ostrava' | 'rome' | 'milano' | 'vienna'>('all');
  const [selectedType, setSelectedType] = useState<'all' | 'tram' | 'bus' | 'trolley' | 'night' | 'train'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Map active vehicles to line names for real-time counts and list view
  const activeVehiclesByLine = useMemo(() => {
    const map: Record<string, Vehicle[]> = {};
    vehicles.forEach(v => {
      const lineKey = String(v.line || v.lineId || '').trim().toUpperCase();
      if (!lineKey) return;
      if (!map[lineKey]) map[lineKey] = [];
      map[lineKey].push(v);
    });
    return map;
  }, [vehicles]);

  // Statistics per city
  const cityStats = useMemo(() => {
    const stats = {
      praha: 0,
      ostrava: 0,
      rome: 0,
      milano: 0,
      vienna: 0,
      total: vehicles.length
    };

    vehicles.forEach(v => {
      const carrier = String(v.carrier || (v as any).przewoznik || '').toLowerCase();
      const lat = v.lat || 0;
      const lng = v.lng || 0;

      if (carrier.includes('pid') || carrier.includes('dpp') || (lat > 49.8 && lat < 50.3 && lng > 14.1 && lng < 14.8)) {
        stats.praha++;
      } else if (carrier.includes('dpo') || carrier.includes('ostrav') || (lat > 49.7 && lat < 50.0 && lng > 18.0 && lng < 18.5)) {
        stats.ostrava++;
      } else if (carrier.includes('atac') || carrier.includes('roma') || (lat > 41.6 && lat < 42.1 && lng > 12.2 && lng < 12.8)) {
        stats.rome++;
      } else if (carrier.includes('atm') || carrier.includes('milano') || (lat > 45.3 && lat < 45.6 && lng > 9.0 && lng < 9.4)) {
        stats.milano++;
      } else if (carrier.includes('wien') || carrier.includes('wiener') || (lat > 48.0 && lat < 48.4 && lng > 16.1 && lng < 16.6)) {
        stats.vienna++;
      } else {
        stats.praha++;
      }
    });

    return stats;
  }, [vehicles]);

  // Filtered line list
  const filteredLines = useMemo(() => {
    return InternationalLinesData.filter(line => {
      if (selectedCity !== 'all' && line.city !== selectedCity) return false;
      if (selectedType !== 'all' && line.type !== selectedType) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesName = line.name.toLowerCase().includes(q);
        const matchesDesc = line.routeDesc.toLowerCase().includes(q);
        const matchesOp = line.operator.toLowerCase().includes(q);
        const matchesDepot = (line.depot || '').toLowerCase().includes(q);
        
        const activeVehs = activeVehiclesByLine[line.name.toUpperCase()] || [];
        const matchesVeh = activeVehs.some(v => 
          (v.sideNumber && v.sideNumber.toLowerCase().includes(q)) ||
          (v.vehicleCode && v.vehicleCode.toLowerCase().includes(q))
        );

        return matchesName || matchesDesc || matchesOp || matchesDepot || matchesVeh;
      }

      return true;
    });
  }, [selectedCity, selectedType, searchQuery, activeVehiclesByLine]);

  // Group filtered lines by city for clear section organization
  const groupedByCity = useMemo(() => {
    const groups: Record<string, LineInfo[]> = {
      praha: [],
      ostrava: [],
      rome: [],
      milano: [],
      vienna: []
    };

    filteredLines.forEach(line => {
      if (groups[line.city]) groups[line.city].push(line);
    });

    return groups;
  }, [filteredLines]);

  const getCityTitle = (cityKey: string) => {
    switch (cityKey) {
      case 'praha': return 'Praga (Pražská integrovaná doprava — PID / DPP)';
      case 'ostrava': return 'Ostrawa (Dopravní podnik Ostrava — DPO)';
      case 'rome': return 'Rzym (ATAC Roma & Roma Servizi per la Mobilità)';
      case 'milano': return 'Mediolan (Azienda Trasporti Milanesi — ATM)';
      case 'vienna': return 'Wiedeń (Wiener Linien — U-Bahn & Straßenbahn)';
      default: return cityKey;
    }
  };

  const getTypeBadge = (type: LineInfo['type']) => {
    switch (type) {
      case 'tram': return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">Tramwaj</span>;
      case 'trolley': return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">Trolejbus</span>;
      case 'bus': return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">Autobus</span>;
      case 'night': return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30">Nocny</span>;
      case 'train': return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Metro / Kolej</span>;
    }
  };

  return (
    <div className={`p-6 space-y-6 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
      {/* Top Banner Header */}
      <div className={`p-5 rounded-2xl border ${isLight ? 'bg-gradient-to-r from-indigo-50 to-amber-50 border-indigo-200' : 'bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border-indigo-800/40'}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs uppercase tracking-wider mb-1">
              <Building2 className="w-4 h-4 text-indigo-400" />
              Rozpis Operacyjny Przewoźników Zagranicznych
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Międzynarodowy Monitoring Transportu
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Sprawdź przypisanie linii, zajezdni oraz podglądaj aktywne pojazdy na żywo w Pradze, Ostrawie, Rzymie, Mediolanie i Wiedniu.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className={`px-4 py-2 rounded-xl border text-center ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Pojazdy Na Żywo</div>
              <div className="text-lg font-black text-emerald-400 flex items-center justify-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                {vehicles.length}
              </div>
            </div>
          </div>
        </div>

        {/* City Live Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mt-5">
          <div className={`p-3 rounded-xl border transition-all ${selectedCity === 'praha' ? 'border-rose-500 bg-rose-500/10' : isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
            <div className="text-[10px] font-bold text-slate-400">Praga (PID)</div>
            <div className="text-base font-black text-rose-400 mt-0.5">{cityStats.praha} poj.</div>
          </div>
          <div className={`p-3 rounded-xl border transition-all ${selectedCity === 'ostrava' ? 'border-sky-500 bg-sky-500/10' : isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
            <div className="text-[10px] font-bold text-slate-400">Ostrawa (DPO)</div>
            <div className="text-base font-black text-sky-400 mt-0.5">{cityStats.ostrava} poj.</div>
          </div>
          <div className={`p-3 rounded-xl border transition-all ${selectedCity === 'rome' ? 'border-amber-500 bg-amber-500/10' : isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
            <div className="text-[10px] font-bold text-slate-400">Rzym (ATAC)</div>
            <div className="text-base font-black text-amber-400 mt-0.5">{cityStats.rome} poj.</div>
          </div>
          <div className={`p-3 rounded-xl border transition-all ${selectedCity === 'milano' ? 'border-cyan-400 bg-cyan-400/10' : isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
            <div className="text-[10px] font-bold text-slate-400">Mediolan (ATM)</div>
            <div className="text-base font-black text-cyan-300 mt-0.5">{cityStats.milano} poj.</div>
          </div>
          <div className={`p-3 rounded-xl border transition-all ${selectedCity === 'vienna' ? 'border-red-500 bg-red-500/10' : isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
            <div className="text-[10px] font-bold text-slate-400">Wiedeń (WL)</div>
            <div className="text-base font-black text-red-400 mt-0.5">{cityStats.vienna} poj.</div>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className={`p-4 rounded-xl border space-y-3 ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Szukaj linii, przewoźnika lub trasy..."
              className={`w-full pl-9 pr-4 py-2 text-xs rounded-lg border outline-none transition-all ${
                isLight 
                  ? 'bg-slate-50 border-slate-300 focus:border-indigo-500 text-slate-800' 
                  : 'bg-slate-950 border-slate-800 focus:border-indigo-500 text-slate-100'
              }`}
            />
          </div>

          {/* Type Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 md:pb-0">
            <button
              onClick={() => setSelectedType('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                selectedType === 'all' 
                  ? 'bg-indigo-600 text-white' 
                  : isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              Wszystkie typy
            </button>
            <button
              onClick={() => setSelectedType('train')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                selectedType === 'train' 
                  ? 'bg-emerald-600 text-white' 
                  : isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              Metro / Kolej
            </button>
            <button
              onClick={() => setSelectedType('tram')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                selectedType === 'tram' 
                  ? 'bg-amber-600 text-white' 
                  : isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              Tramwaje
            </button>
            <button
              onClick={() => setSelectedType('trolley')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                selectedType === 'trolley' 
                  ? 'bg-cyan-600 text-white' 
                  : isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              Trolejbusy
            </button>
            <button
              onClick={() => setSelectedType('bus')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                selectedType === 'bus' 
                  ? 'bg-indigo-600 text-white' 
                  : isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              Autobusy
            </button>
          </div>
        </div>

        {/* City Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pt-2 border-t border-slate-800/40">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider shrink-0">Miasto:</span>
          {[
            { id: 'all', label: 'Wszystkie Miasta' },
            { id: 'praha', label: 'Praga (PID)' },
            { id: 'ostrava', label: 'Ostrawa (DPO)' },
            { id: 'rome', label: 'Rzym (ATAC)' },
            { id: 'milano', label: 'Mediolan (ATM)' },
            { id: 'vienna', label: 'Wiedeń (WL)' }
          ].map(city => (
            <button
              key={city.id}
              onClick={() => setSelectedCity(city.id as any)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all shrink-0 ${
                selectedCity === city.id 
                  ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50' 
                  : isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-950 text-slate-400 hover:bg-slate-800'
              }`}
            >
              {city.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Breakdown Sections */}
      <div className="space-y-8">
        {(Object.keys(groupedByCity) as Array<keyof typeof groupedByCity>).map(cityKey => {
          const lines = groupedByCity[cityKey];
          if (lines.length === 0) return null;

          return (
            <div key={cityKey} className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/60 pb-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-indigo-400" />
                  <h3 className="font-bold text-sm tracking-wide">
                    {getCityTitle(cityKey)}
                  </h3>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                    {lines.length} linii
                  </span>
                </div>
              </div>

              {/* Line Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {lines.map(line => {
                  const activeVehs = activeVehiclesByLine[line.name.toUpperCase()] || [];

                  return (
                    <div 
                      key={line.id} 
                      className={`p-4 rounded-xl border transition-all duration-200 hover:shadow-lg flex flex-col justify-between ${
                        isLight 
                          ? 'bg-white border-slate-200 hover:border-indigo-300' 
                          : 'bg-slate-900/80 border-slate-800/80 hover:border-indigo-500/50'
                      }`}
                    >
                      <div>
                        {/* Line Header & Badges */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-black tracking-tight px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white shadow-sm">
                              {line.name}
                            </span>
                            {getTypeBadge(line.type)}
                          </div>

                          {/* Live count badge */}
                          <div className={`px-2.5 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 ${
                            activeVehs.length > 0 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-slate-800/50 text-slate-500 border border-slate-700/30'
                          }`}>
                            <span className={`w-2 h-2 rounded-full ${activeVehs.length > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                            {activeVehs.length} na trasie
                          </div>
                        </div>

                        {/* Route Description */}
                        <p className="text-xs font-semibold text-slate-300 line-clamp-2 mb-3">
                          {line.routeDesc}
                        </p>

                        {/* Operator & Depot Metadata */}
                        <div className="space-y-1.5 pt-2 border-t border-slate-800/40 text-[11px] text-slate-400">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Przewoźnik:</span>
                            <span className="font-bold text-slate-200">{line.operator}</span>
                          </div>
                          {line.depot && (
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Zajezdnia / Depo:</span>
                              <span className="font-medium text-indigo-300">{line.depot}</span>
                            </div>
                          )}
                        </div>

                        {/* Active Vehicles Side Numbers */}
                        {activeVehs.length > 0 && (
                          <div className="mt-3 pt-2 border-t border-slate-800/40">
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                              Aktywne pojazdy:
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {activeVehs.slice(0, 8).map((v, vIdx) => (
                                <button
                                  key={`cb-veh-${v.id}-${vIdx}`}
                                  onClick={() => {
                                    if (onSelectVehicleId) onSelectVehicleId(v.id);
                                    if (onNavigateToMap) onNavigateToMap();
                                  }}
                                  className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/40 border border-indigo-500/30 transition-all flex items-center gap-1"
                                >
                                  #{v.sideNumber || v.vehicleCode || '---'}
                                </button>
                              ))}
                              {activeVehs.length > 8 && (
                                <span className="text-[10px] text-slate-400 self-center pl-1 font-semibold">
                                  +{activeVehs.length - 8} więcej
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Line Action Button */}
                      <div className="mt-4 pt-3 border-t border-slate-800/40 flex items-center justify-end">
                        <button
                          onClick={() => {
                            if (onSelectLine) onSelectLine(line.name);
                            if (onNavigateToMap) onNavigateToMap();
                          }}
                          className="text-xs font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
                        >
                          Pokaż na mapie
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
