/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Settings, 
  Shield, 
  RefreshCw, 
  Layers, 
  Heart, 
  Menu, 
  HelpCircle, 
  Globe, 
  Palette, 
  Check, 
  Eye, 
  Compass, 
  Clock, 
  SlidersHorizontal,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  Sun
} from 'lucide-react';
import { PolandFlag, UKFlag, CzechFlag } from './VectorFlags';
import { Vehicle, TransitStop, TransitLine, updateGlobalLines } from '../data/transitData';

// Translation Dictionary for Settings
const TRANSLATIONS = {
  pl: {
    tytulUstawienia: 'Ustawienia Aplikacji',
    opisUstawienia: 'Konfiguracja wyglądu mapy, interfejsu, znaczników GPS oraz zachowania floty.',
    podkladMapy: 'Styl i Podkład Mapy',
    opisPodklad: 'Wybierz styl podkładu kartograficznego dla mapy na żywo.',
    parametryGps: 'Parametry Odświeżania GPS',
    opisGps: 'Steruj prędkością aktualizacji pozycji pojazdów na mapie.',
    pasekLinii: 'Pokazuj pasek linii na mapie',
    interwal: 'Interwał odświeżania',
    resetujPozycje: 'Resetuj pozycje pojazdów',
    oProgramie: 'O Programie Albatrosova',
    wersja: 'Wersja',
    srodowisko: 'Środowisko',
    strefa: 'Strefa czasowa',
    stworzoneDla: 'Aplikacja monitorowania międzynarodowego transportu publicznego.',
    aktywny: 'Aktywny',
    wstrzymany: 'Wstrzymany',
    wlaczony: 'Włączony',
    wylaczony: 'Wyłączony',

    // New categories & labels
    kategoriaWizualna: 'Wygląd i Opcje Mapy',
    okragleZnaczniki: 'Okrągłe znaczniki (uproszczone)',
    okragleZnacznikiOpis: 'Pokazuje okrągłe ikony z numerem linii i uproszczonym dymkiem',
    pokazujTaborowy: 'Pokazuj numer taborowy',
    pokazujTaborowyOpis: 'Wyświetla numer boczny pojazdu na lub obok znacznika',
    pokazujBrygade: 'Pokazuj numer brygady',
    pokazujBrygadeOpis: 'Pokazuje numer brygady operacyjnej pojazdu na mapie',
    pokazujOpoznienie: 'Pokazuj opóźnienie',
    pokazujOpoznienieOpis: 'Wyświetla czas opóźnienia bezpośrednio na znaczniku',
    pokazujDymkiPojazdu: 'Dymki (chmurki) pojazdów na mapie',
    pokazujDymkiPojazduOpis: 'Włącza/wyłącza stałe etykiety tekstowe (tabor/brygada/opóźnienie) nad pojazdami na mapie.',
    kolorGpsDelay: 'Kolory oparte na opóźnieniu',
    kolorGpsDelayOpis: 'Zmienia kolor główny znacznika w zależności od punktualności',
    nieMinimalizuj: 'Nie minimalizuj znaczków poniżej zoom 15',
    nieMinimalizujOpis: 'Znaczniki zostają pełnowymiarowe na zoom 14, 13 i mniejszych',
    odwroconaPunktualnosc: 'Odwrócone kolory punktualności',
    odwroconaPunktualnoscOpis: 'Zamienia kolory statusów (np. opóźniony na zielony, na czas na czerwony)',
    tylkoWybranyPojazd: 'Pokaż tylko wybrany pojazd',
    tylkoWybranyPojazdOpis: 'Po kliknięciu w pojazd reszta zostaje ukryta, dopóki go nie odklikasz',
    zawszeHover: 'Zawsze pokazuj informacje przy najechaniu',
    zawszeHoverOpis: 'Włącza dymek informacyjny na każdym poziomie przybliżenia (domyślnie tylko zoom 15+)',
    strefaUrzadzenia: 'Czas w strefie czasowej urządzenia',
    strefaUrzadzeniaOpis: 'Pokazuje czasy odjazdów dostosowane do ustawień Twojego urządzenia',
    horizontalScheduleLayout: 'Poziomy rozkład w panelu pojazdu',
    horizontalScheduleLayoutOpis: 'Włącza poziomy układ przystanków zamiast domyślnego pionowego w panelu wybranego pojazdu',
    hideStopNamesInRoutePanel: 'Ukryj nazwy przystanków w trasie',
    hideStopNamesInRoutePanelOpis: 'Nie wyświetla nazw przystanków w dolnym panelu podglądu trasy',
    showRouteStopLabels: 'Napisy pod przystankami na mapie w widoku trasy',
    showRouteStopLabelsOpis: 'Wyświetla etykiety z nazwami przystanków pod punktami trasy bezpośrednio na mapie',
    useDelayColorForEverything: 'Cały panel w kolorze opóźnienia',
    useDelayColorForEverythingOpis: 'Zmienia kolor menu, paska bocznego i trasy na kolor aktualnego opóźnienia pojazdu',
    useDelayColorForPanel: 'Panel pojazdu w kolorze opóźnienia',
    useDelayColorForPanelOpis: 'Zmienia tło dolnego panelu ze szczegółami wybranego pojazdu na kolor jego opóźnienia',
    useDelayColorForRoute: 'Trasa w kolorze opóźnienia',
    useDelayColorForRouteOpis: 'Rysuje linię trasy wybranego pojazdu na mapie w kolorze jego aktualnego opóźnienia',
    pokazujBrygadePrzystanek: 'Pokazuj brygadę w panelu przystanku',
    pokazujBrygadePrzystanekOpis: 'Wyświetla numer brygady przy odjazdach w panelu przystanku',
    pokazujTaborowyPrzystanek: 'Pokazuj numer taborowy w panelu przystanku',
    pokazujTaborowyPrzystanekOpis: 'Wyświetla numer boczny (taborowy) przy odjazdach w panelu przystanku',
    disableVehiclePopup: 'Ukrywaj dymki pojazdów (popupy)',
    disableVehiclePopupOpis: 'Wyłącza dymek szczegółów pojazdu po kliknięciu zawierający opóźnienie i GPS.',
    hideSchedulesLiveVehicles: 'Ukrywaj dymki pojazdów w rozkładzie',
    hideSchedulesLiveVehiclesOpis: 'Ukrywa pulsujące dymki (chmurki) z numerami bocznymi i opóźnieniami na liście kolejnych przystanków.',
    hideArrivalsAtTerminalStops: 'Ukrywaj przyjazdy na pętlach',
    hideArrivalsAtTerminalStopsOpis: 'Ukrywa kursy przyjazdowe (kończące trasę) na przystankach początkowo-końcowych, wyświetlając wyłącznie same odjazdy.',
    hideDepartedDelay: 'Czas rozkładowy dla minionych przystanków',
    hideDepartedDelayOpis: 'Wyświetla planową godzinę odjazdu (zamiast rzeczywistej z opóźnieniem) dla przystanków, z których pojazd już odjechał.',
    
    // Theme & Language
    jezyk: 'Język / Language',
    motyw: 'Motyw Aplikacji',
    wybierzMotyw: 'Zmień szatę graficzną całej aplikacji',
    czcionka: 'Czcionka interfejsu',
    wybierzCzcionke: 'Wybierz krój pisma dla menu, rozkładów jazdy itp.',
    motywJasny: 'Jasny (Positron Light)',
    motywCiemny: 'Ciemny (Cosmic Dark)',
    motywMidnight: 'Midnight AMOLED (Pure Black)',
    motywSzary: 'Szary (Slate Gray)',
    
    // Help popovers
    legendaKolorow: 'Objaśnienie kolorów opóźnień',
    legendaTekst: 'W trybie kolorowania opóźnień, znaczniki przyjmują barwy:',
    legendaNaCzas: 'O czasie / małe opóźnienie (0-2 min):',
    legendaSpozniony: 'Spóźniony (>2 min):',
    legendaPrzyspieszony: 'Przyśpieszony (<0 min):',
    legendaOdwrocona: 'W trybie odwróconym kolory zielony i czerwony zostają zamienione miejscami.'
  },
  en: {
    tytulUstawienia: 'Application Settings',
    opisUstawienia: 'Configure map styles, interface and GPS markers.',
    podkladMapy: 'Map Style & Base',
    opisPodklad: 'Choose the base map styling for live transit map tracking.',
    parametryGps: 'GPS Refresh Parameters',
    opisGps: 'Control the update frequency of vehicle positions on the map.',
    pasekLinii: 'Show lines bar on map',
    interwal: 'Refresh interval',
    resetujPozycje: 'Reset vehicle positions',
    oProgramie: 'About Albatrosova',
    wersja: 'Version',
    srodowisko: 'Environment',
    strefa: 'Time zone',
    stworzoneDla: 'International public transit monitoring application.',
    aktywny: 'Active',
    wstrzymany: 'Paused',
    wlaczony: 'Enabled',
    wylaczony: 'Disabled',

    // New categories & labels
    kategoriaWizualna: 'Map & Marker Visuals',
    okragleZnaczniki: 'Round markers (simplified)',
    okragleZnacznikiOpis: 'Shows round icon with line number and simplified tooltip',
    pokazujTaborowy: 'Show side number',
    pokazujTaborowyOpis: 'Displays vehicle inventory number on or near the marker',
    pokazujBrygade: 'Show brigade number',
    pokazujBrygadeOpis: 'Shows the operational brigade number on the map',
    pokazujOpoznienie: 'Show delay',
    pokazujOpoznienieOpis: 'Displays delay minutes directly on the marker',
    pokazujDymkiPojazdu: 'Show vehicle labels (bubbles)',
    pokazujDymkiPojazduOpis: 'Displays a label with side number/brigade/delay directly below the vehicle icon on the map',
    kolorGpsDelay: 'Color based on delay',
    kolorGpsDelayOpis: 'Changes the marker color depending on vehicle punctuality',
    nieMinimalizuj: 'Do not minimize markers below zoom 15',
    nieMinimalizujOpis: 'Markers stay full-size on zoom 14, 13 and below',
    odwroconaPunktualnosc: 'Inverted punctuality colors',
    odwroconaPunktualnoscOpis: 'Swaps status colors (e.g. delayed is green, on time is red)',
    tylkoWybranyPojazd: 'Show only selected vehicle',
    tylkoWybranyPojazdOpis: 'Clicking a vehicle hides all other vehicles until deselected',
    zawszeHover: 'Always show hover information',
    zawszeHoverOpis: 'Enables tooltip info at any zoom level (default is zoom 15+ only)',
    strefaUrzadzenia: 'Times in device timezone',
    strefaUrzadzeniaOpis: 'Shows departure times matching your device settings',
    horizontalScheduleLayout: 'Horizontal vehicle schedule layout',
    horizontalScheduleLayoutOpis: 'Enables horizontal stops list layout instead of default vertical list inside vehicle panel',
    hideStopNamesInRoutePanel: 'Hide stop names in route preview',
    hideStopNamesInRoutePanelOpis: 'Hides stop name text inside the bottom sheet route preview list',
    showRouteStopLabels: 'Stop labels under markers in route view',
    showRouteStopLabelsOpis: 'Displays stop name tooltips under route markers directly on the map',
    useDelayColorForEverything: 'Delay-color whole vehicle panel',
    useDelayColorForEverythingOpis: 'Forces menu, route timeline, and sub-panels to match the active delay color',
    useDelayColorForPanel: 'Delay-color vehicle details panel',
    useDelayColorForPanelOpis: 'Changes the background of the bottom vehicle details sheet to match its current delay color',
    useDelayColorForRoute: 'Delay-color route line',
    useDelayColorForRouteOpis: 'Renders the selected vehicle\'s route path on the map in its active delay color',
    pokazujBrygadePrzystanek: 'Show brigade in stop panel',
    pokazujBrygadePrzystanekOpis: 'Displays the brigade number next to departures in the stop panel',
    pokazujTaborowyPrzystanek: 'Show fleet number in stop panel',
    pokazujTaborowyPrzystanekOpis: 'Displays the vehicle fleet/side number next to departures in the stop panel',
    disableVehiclePopup: 'Hide vehicle detail popups',
    disableVehiclePopupOpis: 'Disables the popup window that appears when clicking a vehicle on the map.',
    hideSchedulesLiveVehicles: 'Hide live vehicles in schedules',
    hideSchedulesLiveVehiclesOpis: 'Hides the pulsing badges showing side number and delay on the stop route sequence list.',
    hideArrivalsAtTerminalStops: 'Hide arrivals at terminal stops',
    hideArrivalsAtTerminalStopsOpis: 'Hides arrival trips (terminating courses) at start/end stations, displaying departures only.',
    hideDepartedDelay: 'Show scheduled time for past stops',
    hideDepartedDelayOpis: 'Displays scheduled departure time (instead of delay-adjusted time) for stops from which the vehicle has already departed.',

    // Theme & Language
    jezyk: 'Language / Język',
    motyw: 'Application Theme',
    wybierzMotyw: 'Change color theme of the entire application',
    czcionka: 'Interface Font',
    wybierzCzcionke: 'Choose typography/font for menus, timetables, etc.',
    motywJasny: 'Light (Positron Light)',
    motywCiemny: 'Dark (Cosmic Dark)',
    motywMidnight: 'Midnight AMOLED (Pure Black)',
    motywSzary: 'Gray (Slate Gray)',

    // Help popovers
    legendaKolorow: 'Delay Colors Legend',
    legendaTekst: 'In delay coloring mode, markers use these colors:',
    legendaNaCzas: 'On time / small delay (0-2 min):',
    legendaSpozniony: 'Delayed (>2 min):',
    legendaPrzyspieszony: 'Early (<0 min):',
    legendaOdwrocona: 'In inverted mode, green and red colors are swapped.'
  },
  cs: {
    tytulUstawienia: 'Nastavení aplikace',
    opisUstawienia: 'Konfigurace vzhledu mapy, rozhraní, GPS značek a chování flotily.',
    podkladMapy: 'Styl a podklad mapy',
    opisPodklad: 'Vyberte styl kartografického podkladu pro živou mapu.',
    parametryGps: 'Parametry aktualizace GPS',
    opisGps: 'Ovládejte rychlost aktualizace pozic vozidel na mapě.',
    pasekLinii: 'Zobrazit panel linek na mapě',
    interwal: 'Interval aktualizace',
    resetujPozycje: 'Resetovat pozice vozidel',
    oProgramie: 'O programu Albatrosova',
    wersja: 'Verze',
    srodowisko: 'Prostředí',
    strefa: 'Časové pásmo',
    stworzoneDla: 'Mezinárodní systém pro sledování veřejné dopravy.',
    aktywny: 'Aktivní',
    wstrzymany: 'Pozastaveno',
    wlaczony: 'Zapnuto',
    wylaczony: 'Vypnuto',

    // New categories & labels
    kategoriaWizualna: 'Vzhled a Možnosti Mapy',
    okragleZnaczniki: 'Kulaté značky (zjednodušené)',
    okragleZnacznikiOpis: 'Zobrazuje kulaté ikony s číslem linky a zjednodušenou bublinou',
    pokazujTaborowy: 'Zobrazovat evidenční číslo',
    pokazujTaborowyOpis: 'Zobrazuje evidenční číslo vozidla na značce nebo vedle ní',
    pokazujBrygade: 'Zobrazovat číslo oběhu/pořadí',
    pokazujBrygadeOpis: 'Zobrazuje číslo oběhu (pořadí) vozidla na mapě',
    pokazujOpoznienie: 'Zobrazovat zpoždění',
    pokazujOpoznienieOpis: 'Zobrazuje čas zpoždění přímo na značce',
    pokazujDymkiPojazdu: 'Bubliny vozidel na mapě',
    pokazujDymkiPojazduOpis: 'Zapne/vypne trvalé textové štítky (evidenční číslo/oběh/zpoždění) nad vozidly.',
    kolorGpsDelay: 'Barvy založené na zpoždění',
    kolorGpsDelayOpis: 'Mění hlavní barvu značky v závislosti na dochvilnosti',
    nieMinimalizuj: 'Neminimalizovat značky pod zoom 15',
    nieMinimalizujOpis: 'Značky zůstávají v plné velikosti při zoomu 14, 13 a menším',
    odwroconaPunktualnosc: 'Obrácené barvy dochvilnosti',
    odwroconaPunktualnoscOpis: 'Záměna barev stavů (např. zpožděné zeleně, včas červeně)',
    tylkoWybranyPojazd: 'Zobrazit pouze vybrané vozidlo',
    tylkoWybranyPojazdOpis: 'Po kliknutí na vozidlo se ostatní skryjí, dokud jej neodkliknete',
    zawszeHover: 'Vždy zobrazovat info při najetí myší',
    zawszeHoverOpis: 'Zapne informační bublinu na jakékoli úrovni přiblížení (výchozí je pouze zoom 15+)',
    strefaUrzadzenia: 'Čas v časovém pásmu zařízení',
    strefaUrzadzeniaOpis: 'Zobrazuje časy odjezdů přizpůsobené nastavení vašeho zařízení',
    horizontalScheduleLayout: 'Horizontální rozvrh v panelu vozidla',
    horizontalScheduleLayoutOpis: 'Zapne horizontální uspořádání zastávek namísto výchozího svislého',
    hideStopNamesInRoutePanel: 'Skrýt názvy zastávek v trase',
    hideStopNamesInRoutePanelOpis: 'Nezobrazuje názvy zastávek v dolním panelu náhledu trasy',
    showRouteStopLabels: 'Názvy zastávek na mapě v náhledu trasy',
    showRouteStopLabelsOpis: 'Zobrazuje štítky s názvy zastávek pod body trasy přímo na mapě',
    useDelayColorForEverything: 'Celý panel v barvě zpoždění',
    useDelayColorForEverythingOpis: 'Mění barvu menu, bočního panelu a trasy podle aktuálního zpoždění vozidla',
    useDelayColorForPanel: 'Panel vozidla v barvě zpoždění',
    useDelayColorForPanelOpis: 'Mění pozadí dolního panelu s detaily vybraného vozidla podle jeho zpoždění',
    useDelayColorForRoute: 'Trasa v barvě zpoždění',
    useDelayColorForRouteOpis: 'Vykresluje linku trasy vybraného vozidla v barvě jeho aktuálního zpoždění',
    pokazujBrygadePrzystanek: 'Zobrazovat oběh v panelu zastávky',
    pokazujBrygadePrzystanekOpis: 'Zobrazuje číslo pořadí (oběhu) u odjezdů v panelu zastávky',
    pokazujTaborowyPrzystanek: 'Zobrazovat evidenční číslo v panelu zastávky',
    pokazujTaborowyPrzystanekOpis: 'Zobrazuje evidenční číslo u odjezdů v panelu zastávky',
    disableVehiclePopup: 'Skrývat bubliny vozidel (popupy)',
    disableVehiclePopupOpis: 'Vypne detailní bublinu vozidla po kliknutí obsahující zpoždění a GPS.',
    hideSchedulesLiveVehicles: 'Skrývat bubliny vozidel v jízdním řádu',
    hideSchedulesLiveVehiclesOpis: 'Skryje blikající bubliny s evidenčními čísly a zpožděními v seznamu zastávek.',
    hideArrivalsAtTerminalStops: 'Skrývat příjezdy na konečných',
    hideArrivalsAtTerminalStopsOpis: 'Skryje příjezdy (končící spoje) na konečných zastávkách a zobrazí pouze odjezdy.',
    hideDepartedDelay: 'Plánovaný čas pro minulé zastávky',
    hideDepartedDelayOpis: 'Zobrazuje plánovaný čas odjezdu (namísto skutečného se zpožděním) pro zastávky, ze kterých vozidlo již odjelo.',

    // Theme & Language
    jezyk: 'Jazyk / Language / Jazyk',
    motyw: 'Motiv aplikace',
    wybierzMotyw: 'Změnit grafický motiv celé aplikace',
    czcionka: 'Písmo rozhraní',
    wybierzCzcionke: 'Vyberte písmo pro menu, jízdní řády atd.',
    motywJasny: 'Světlý (Positron Light)',
    motywCiemny: 'Tmavý (Cosmic Dark)',
    motywMidnight: 'Půlnoční AMOLED (Pure Black)',
    motywSzary: 'Šedý (Slate Gray)',

    // Help popovers
    legendaKolorow: 'Vysvětlení barev zpoždění',
    legendaTekst: 'V režimu vybarvování zpoždění mají značky tyto barvy:',
    legendaNaCzas: 'Včas / malé zpoždění (0-2 min):',
    legendaSpozniony: 'Zpožděný (>2 min):',
    legendaPrzyspieszony: 'Předstih (<0 min):',
    legendaOdwrocona: 'V obráceném režimu jsou zelená a červená barva prohozeny.'
  }
};

interface UstawieniaProps {
  mapStyle: 'light' | 'dark' | 'osm' | 'dark_osm';
  onMapStyleChange: (style: 'light' | 'dark' | 'osm' | 'dark_osm') => void;
  refreshInterval: number;
  onRefreshIntervalChange: (sec: number) => void;
  onToggleSidebar?: () => void;
  showLinesBar?: boolean;
  onToggleLinesBar?: (val: boolean) => void;

  // NEW pref states passed from App
  language: 'pl' | 'en' | 'cs';
  onLanguageChange: (lang: 'pl' | 'en' | 'cs') => void;
  theme: 'light' | 'dark' | 'midnight' | 'gray';
  onThemeChange: (theme: 'light' | 'dark' | 'midnight' | 'gray') => void;
  roundMarkers: boolean;
  onRoundMarkersChange: (val: boolean) => void;
  showSideNumber: boolean;
  onShowSideNumberChange: (val: boolean) => void;
  showBrigadeNumber: boolean;
  onShowBrigadeNumberChange: (val: boolean) => void;
  showBrigadeInStopPanel: boolean;
  onShowBrigadeInStopPanelChange: (val: boolean) => void;
  showVehicleInStopPanel: boolean;
  onShowVehicleInStopPanelChange: (val: boolean) => void;
  showDelay: boolean;
  onShowDelayChange: (val: boolean) => void;
  showVehicleLabels: boolean;
  onShowVehicleLabelsChange: (val: boolean) => void;
  colorMarkersByDelay: boolean;
  onColorMarkersByDelayChange: (val: boolean) => void;
  dontMinimizeMarkers: boolean;
  onDontMinimizeMarkersChange: (val: boolean) => void;
  useDeviceTimeZone: boolean;
  onUseDeviceTimeZoneChange: (val: boolean) => void;
  invertedPunctuality: boolean;
  onInvertedPunctualityChange: (val: boolean) => void;
  showOnlySelectedVehicle: boolean;
  onShowOnlySelectedVehicleChange: (val: boolean) => void;
  alwaysShowHoverInfo: boolean;
  onAlwaysShowHoverInfoChange: (val: boolean) => void;
  selectedFont: string;
  onSelectedFontChange: (font: string) => void;
  horizontalScheduleLayout: boolean;
  onHorizontalScheduleLayoutChange: (val: boolean) => void;
  hideStopNamesInRoutePanel: boolean;
  onHideStopNamesInRoutePanelChange: (val: boolean) => void;
  showRouteStopLabels?: boolean;
  onShowRouteStopLabelsChange?: (val: boolean) => void;
  useDelayColorForEverything: boolean;
  onUseDelayColorForEverythingChange: (val: boolean) => void;
  useDelayColorForPanel: boolean;
  onUseDelayColorForPanelChange: (val: boolean) => void;
  useDelayColorForRoute: boolean;
  onUseDelayColorForRouteChange: (val: boolean) => void;
  disableVehiclePopup?: boolean;
  onDisableVehiclePopupChange?: (val: boolean) => void;
  hideSchedulesLiveVehicles?: boolean;
  onHideSchedulesLiveVehiclesChange?: (val: boolean) => void;
  hideArrivalsAtTerminalStops?: boolean;
  onHideArrivalsAtTerminalStopsChange?: (val: boolean) => void;
  hideDepartedDelay?: boolean;
  onHideDepartedDelayChange?: (val: boolean) => void;
  firebasePhotos?: Record<string, any>;
  vehicles?: Vehicle[];
  onUpdateStops?: (stops: Record<string, TransitStop>) => void;
  onUpdateLines?: () => void;
  mapPresets?: Record<string, any>;
  onApplyPreset?: (preset: any) => void;
  changelogVersion?: string | null;
  onOpenChangelog?: () => void;
  customTramColor?: string;
  customBusColor?: string;
  customNightColor?: string;
  customSeasonalColor?: string;
  onVehicleColorsChange?: (tramColor: string, busColor: string, nightColor?: string, seasonalColor?: string) => void;
  onOpenPhotographersModal?: () => void;
}

function darkenColor(hex: string, percent: number): string {
  hex = hex.replace(/^\s*#|\s*$/g, '');
  if (hex.length === 3) {
    hex = hex.replace(/(.)/g, '$1$1');
  }
  let r = parseInt(hex.substring(0, 2), 16);
  let g = parseInt(hex.substring(2, 4), 16);
  let b = parseInt(hex.substring(4, 6), 16);

  r = Math.max(0, Math.min(255, Math.floor(r * (1 - percent / 100))));
  g = Math.max(0, Math.min(255, Math.floor(g * (1 - percent / 100))));
  b = Math.max(0, Math.min(255, Math.floor(b * (1 - percent / 100))));

  const rHex = r.toString(16).padStart(2, '0');
  const gHex = g.toString(16).padStart(2, '0');
  const bHex = b.toString(16).padStart(2, '0');

  return `#${rHex}${gHex}${bHex}`;
}

interface ToggleCardProps {
  title: string;
  description: string;
  value: boolean;
  onChange: (val: boolean) => void;
  isLight: boolean;
  helpElement?: React.ReactNode;
}

function ToggleCard({ title, description, value, onChange, isLight, helpElement }: ToggleCardProps) {
  return (
    <div
      onClick={() => onChange(!value)}
      className={`flex items-center justify-between p-3.5 rounded-xl border-2 transition-all duration-150 cursor-pointer select-none w-full hover:scale-[1.005] active:scale-[0.995] ${
        value
          ? isLight
            ? 'bg-emerald-50/50 border-emerald-500 text-emerald-950 shadow-sm'
            : 'bg-emerald-950/20 border-emerald-500 text-emerald-100 shadow-sm'
          : isLight
            ? 'bg-white border-rose-400 hover:border-rose-500 shadow-2xs'
            : 'bg-slate-900/60 border-rose-600/70 hover:border-rose-500 shadow-2xs'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-xs font-bold block ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
            {title}
          </span>
          {helpElement}
        </div>
        <span className={`text-[10px] leading-tight block mt-0.5 whitespace-normal ${
          isLight ? 'text-slate-600' : 'text-slate-400'
        }`}>
          {description}
        </span>
      </div>
    </div>
  );
}

export default function Ustawienia({
  mapStyle,
  onMapStyleChange,
  refreshInterval,
  onRefreshIntervalChange,
  onToggleSidebar,
  showLinesBar,
  onToggleLinesBar,

  // New pref values
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  roundMarkers,
  onRoundMarkersChange,
  showSideNumber,
  onShowSideNumberChange,
  showBrigadeNumber,
  onShowBrigadeNumberChange,
  showBrigadeInStopPanel,
  onShowBrigadeInStopPanelChange,
  showVehicleInStopPanel,
  onShowVehicleInStopPanelChange,
  showVehicleLabels,
  onShowVehicleLabelsChange,
  showDelay,
  onShowDelayChange,
  colorMarkersByDelay,
  onColorMarkersByDelayChange,
  dontMinimizeMarkers,
  onDontMinimizeMarkersChange,
  useDeviceTimeZone,
  onUseDeviceTimeZoneChange,
  invertedPunctuality,
  onInvertedPunctualityChange,
  showOnlySelectedVehicle,
  onShowOnlySelectedVehicleChange,
  alwaysShowHoverInfo,
  onAlwaysShowHoverInfoChange,
  selectedFont,
  onSelectedFontChange,
  horizontalScheduleLayout,
  onHorizontalScheduleLayoutChange,
  hideStopNamesInRoutePanel,
  onHideStopNamesInRoutePanelChange,
  showRouteStopLabels = true,
  onShowRouteStopLabelsChange,
  useDelayColorForEverything,
  onUseDelayColorForEverythingChange,
  useDelayColorForPanel,
  onUseDelayColorForPanelChange,
  useDelayColorForRoute,
  onUseDelayColorForRouteChange,
  disableVehiclePopup = false,
  onDisableVehiclePopupChange,
  hideSchedulesLiveVehicles = false,
  onHideSchedulesLiveVehiclesChange,
  hideArrivalsAtTerminalStops = false,
  onHideArrivalsAtTerminalStopsChange,
  hideDepartedDelay = false,
  onHideDepartedDelayChange,
  firebasePhotos = {},
  vehicles = [],
  onUpdateStops,
  onUpdateLines,
  mapPresets = {},
  onApplyPreset = () => {},
  changelogVersion = null,
  onOpenChangelog,
  customTramColor: customTramColorProp = '#F7941F',
  customBusColor: customBusColorProp = '#bd202e',
  customNightColor: customNightColorProp = '#000000',
  customSeasonalColor: customSeasonalColorProp = '#38bdf8',
  onVehicleColorsChange,
}: UstawieniaProps) {
  const [showColorLegend, setShowColorLegend] = useState(false);
  const [previewType, setPreviewType] = useState<'bus' | 'tram' | 'night' | 'seasonal'>('bus');
  const [simulatedDelay, setSimulatedDelay] = useState<number>(0);

  interface ApiDiagnostic {
    name: string;
    url: string;
    desc: string;
    status: 'idle' | 'loading' | 'success' | 'error';
    loadedCount: number;
    totalCount: number;
    errorMsg?: string;
  }

  const [apiStatuses, setApiStatuses] = useState<ApiDiagnostic[]>(() => [
    {
      name: language === 'pl' ? 'Praha (PID Golemio API)' : 'Prague Live Fleet (PID Golemio)',
      url: '/api/golemio/vehicles',
      desc: language === 'pl' ? 'Telemetria GPS na żywo dla Pragi' : 'Live real-time GPS telemetry for Prague',
      status: 'idle',
      loadedCount: 0,
      totalCount: 0
    },
    {
      name: language === 'pl' ? 'Roma (ATAC Real-Time)' : 'Rome Live Fleet (ATAC)',
      url: '/api/rome/vehicles',
      desc: language === 'pl' ? 'Pozycje pojazdów i opóźnienia Rzym' : 'Live vehicle positions and delays for Rome',
      status: 'idle',
      loadedCount: 0,
      totalCount: 0
    },
    {
      name: language === 'pl' ? 'Milano (ATM Real-Time)' : 'Milan Live Fleet (ATM)',
      url: '/api/milano/vehicles',
      desc: language === 'pl' ? 'Metro i pojazdy Mediolan' : 'Metro and surface transit for Milan',
      status: 'idle',
      loadedCount: 0,
      totalCount: 0
    },
    {
      name: language === 'pl' ? 'Ostrawa (DPO Real-Time)' : 'Ostrava Live Fleet (DPO)',
      url: '/api/ostrava/vehicles',
      desc: language === 'pl' ? 'Tramwaje, autobusy i trolejbusy Ostrawa' : 'Trams, buses and trolleybuses in Ostrava',
      status: 'idle',
      loadedCount: 0,
      totalCount: 0
    },
    {
      name: language === 'pl' ? 'Wiedeń (Wiener Linien)' : 'Vienna Live Fleet (Wiener Linien)',
      url: '/api/vienna/vehicles',
      desc: language === 'pl' ? 'U-Bahn, tramwaje i autobusy Wiedeń' : 'U-Bahn, trams and buses in Vienna',
      status: 'idle',
      loadedCount: 0,
      totalCount: 0
    }
  ]);

  const checkApis = async () => {
    const urls = [
      '/api/golemio/vehicles',
      '/api/rome/vehicles',
      '/api/milano/vehicles',
      '/api/ostrava/vehicles',
      '/api/vienna/vehicles'
    ];

    for (const url of urls) {
      setApiStatuses(prev => prev.map(a => a.url === url ? { ...a, status: 'loading' } : a));
      try {
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const list = data.vehicles || data.features || (Array.isArray(data) ? data : Object.keys(data));
          const count = Array.isArray(list) ? list.length : Object.keys(list).length;
          setApiStatuses(prev => prev.map(a => a.url === url ? { ...a, status: 'success', loadedCount: count, totalCount: count } : a));
        } else {
          throw new Error(`HTTP ${res.status}`);
        }
      } catch (e: any) {
        setApiStatuses(prev => prev.map(a => a.url === url ? { ...a, status: 'error', errorMsg: e.message || 'Error' } : a));
      }
    }
  };

  React.useEffect(() => {
    checkApis();
  }, []);

  const getInitialColor = (propVal: string | undefined, cookieKey: string, defaultVal: string) => {
    if (propVal && propVal !== defaultVal) return propVal;
    if (typeof window !== 'undefined') {
      const match = document.cookie.match(new RegExp(`${cookieKey}=([^;]+)`));
      if (match) return decodeURIComponent(match[1]);
      const ls = localStorage.getItem(cookieKey);
      if (ls) return ls;
    }
    return propVal || defaultVal;
  };

  const [tempTramColor, setTempTramColor] = useState(() => getInitialColor(customTramColorProp, 'custom_tram_color', '#F7941F'));
  const [tempBusColor, setTempBusColor] = useState(() => getInitialColor(customBusColorProp, 'custom_bus_color', '#bd202e'));
  const [tempNightColor, setTempNightColor] = useState(() => getInitialColor(customNightColorProp, 'custom_night_color', '#000000'));
  const [tempSeasonalColor, setTempSeasonalColor] = useState(() => getInitialColor(customSeasonalColorProp, 'custom_seasonal_color', '#38bdf8'));
  const [colorSaveSuccess, setColorSaveSuccess] = useState(false);

  React.useEffect(() => {
    setTempTramColor(customTramColorProp);
  }, [customTramColorProp]);

  React.useEffect(() => {
    setTempBusColor(customBusColorProp);
  }, [customBusColorProp]);

  React.useEffect(() => {
    setTempNightColor(customNightColorProp);
  }, [customNightColorProp]);

  React.useEffect(() => {
    setTempSeasonalColor(customSeasonalColorProp);
  }, [customSeasonalColorProp]);

  const handleSaveVehicleColors = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('custom_tram_color', tempTramColor);
      localStorage.setItem('custom_bus_color', tempBusColor);
      localStorage.setItem('custom_night_color', tempNightColor);
      localStorage.setItem('custom_seasonal_color', tempSeasonalColor);
      const d = new Date();
      d.setTime(d.getTime() + (365 * 24 * 60 * 60 * 1000));
      document.cookie = `custom_tram_color=${encodeURIComponent(tempTramColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
      document.cookie = `custom_bus_color=${encodeURIComponent(tempBusColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
      document.cookie = `custom_night_color=${encodeURIComponent(tempNightColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
      document.cookie = `custom_seasonal_color=${encodeURIComponent(tempSeasonalColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
    }
    if (onVehicleColorsChange) {
      onVehicleColorsChange(tempTramColor, tempBusColor, tempNightColor, tempSeasonalColor);
    }
    setColorSaveSuccess(true);
    setTimeout(() => setColorSaveSuccess(false), 3000);
  };


  
  // Live Preview Styling Calculations
  const previewDelayStatus = simulatedDelay > 2 
    ? 'red' 
    : simulatedDelay < 0 
      ? 'blue' 
      : 'green';


  const previewStatusColor = invertedPunctuality 
    ? (previewDelayStatus === 'red' ? 'green' : previewDelayStatus === 'green' ? 'red' : 'blue')
    : previewDelayStatus;

  // Granular 7-level color scale for preview
  let previewStatusHex = '#10b981';
  if (simulatedDelay <= -2) {
    previewStatusHex = '#2563eb';
  } else if (simulatedDelay < 0) {
    previewStatusHex = '#38bdf8';
  } else if (simulatedDelay >= 0 && simulatedDelay < 2) {
    previewStatusHex = '#10b981';
  } else if (simulatedDelay >= 2 && simulatedDelay < 5) {
    previewStatusHex = '#eab308';
  } else if (simulatedDelay >= 5 && simulatedDelay < 10) {
    previewStatusHex = '#f97316';
  } else if (simulatedDelay >= 10) {
    previewStatusHex = '#ef4444';
  }

  const getPreviewColor = () => {
    if (colorMarkersByDelay) return previewStatusHex;
    if (previewType === 'tram') return tempTramColor;
    if (previewType === 'night') return tempNightColor;
    if (previewType === 'seasonal') return tempSeasonalColor;
    return tempBusColor;
  };

  const markerColor = getPreviewColor();

  const delayColorText = previewStatusColor === 'red'
    ? 'text-rose-400'
    : previewStatusColor === 'blue'
      ? 'text-sky-400'
      : 'text-emerald-400';

  const delayTextShort = simulatedDelay > 0 
    ? `+${simulatedDelay}` 
    : simulatedDelay < 0 
      ? `${simulatedDelay}` 
      : '0';
  
  // Translation helper
  const t = (key: keyof typeof TRANSLATIONS['pl']) => {
    return TRANSLATIONS[language][key] || TRANSLATIONS['pl'][key] || '';
  };

  // Dynamic Theme Colors
  const isLight = theme === 'light';
  const isMidnight = theme === 'midnight';

  const wrapperBg = isLight 
    ? 'bg-white text-slate-900' 
    : isMidnight 
      ? 'bg-black text-slate-100' 
      : 'bg-slate-950 text-slate-100';

  const cardBg = isLight
    ? 'bg-slate-50/80 border-slate-200/90 shadow-sm'
    : isMidnight
      ? 'bg-zinc-950 border-zinc-900 shadow-sm'
      : 'bg-slate-900/90 border-slate-800 shadow-sm';

  const headingText = isLight ? 'text-slate-800 font-extrabold' : 'text-white font-bold';
  const subText = isLight ? 'text-slate-500' : 'text-slate-400';
  const labelText = isLight ? 'text-slate-700' : 'text-slate-300';
  const buttonBorder = isLight ? 'border-slate-200 hover:border-slate-300' : 'border-slate-800 hover:border-slate-700';
  const borderLight = isLight ? 'border-slate-200/80' : 'border-slate-800/40';

  const optionContainerBg = isLight
    ? 'bg-slate-200/60 rounded-xl border border-slate-200/90 p-1'
    : 'bg-slate-950 rounded-xl border border-slate-800 p-1';

  return (
    <div id="settings_panel" className={`w-full h-full overflow-y-auto p-4 max-sm:px-0 max-sm:py-3 md:p-6 space-y-6 transition-colors duration-200 ${wrapperBg}`}>
      
      {/* Title Header */}
      <div className="flex items-center justify-between gap-3 max-w-5xl mx-auto w-full max-sm:px-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onToggleSidebar}
            className={`p-2 rounded-xl transition-all cursor-pointer shrink-0 ${
              isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/60' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          <div className="min-w-0">
            <h2 className={`text-2xl font-bold font-display flex items-center gap-2 ${headingText}`}>
              <Settings className="text-indigo-500 h-6 w-6 animate-spin-slow shrink-0" />
              <span className="truncate">{t('tytulUstawienia')}</span>
            </h2>
            <p className={`text-xs mt-1 truncate ${subText}`}>{t('opisUstawienia')}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 max-w-5xl mx-auto w-full">
        
        {/* Box: Theme & Language */}
        <div className={`border p-4 max-sm:px-4 max-sm:rounded-none max-sm:border-x-0 md:p-5 rounded-2xl space-y-4 ${cardBg}`}>
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${headingText}`}>
            <Palette className="h-4 w-4 text-indigo-500" />
            {t('motyw')} & {t('jezyk')}
          </h3>
          <p className={`text-xs leading-relaxed ${subText}`}>
            {t('wybierzMotyw')}
          </p>

          <div className="space-y-3">
            {/* Language Selector */}
            <div className="space-y-1.5">
              <label className={`text-xs font-bold flex items-center gap-1.5 ${labelText}`}>
                <Globe className="h-3.5 w-3.5 text-indigo-400" />
                {t('jezyk')}
              </label>
              <div className={`grid grid-cols-3 gap-1.5 ${optionContainerBg}`}>
                <button
                  onClick={() => onLanguageChange('pl')}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    language === 'pl'
                      ? 'bg-indigo-600 text-white font-bold shadow-sm'
                      : isLight
                        ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                        : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <PolandFlag className="w-4 h-2.5" /> Polski
                </button>
                <button
                  onClick={() => onLanguageChange('en')}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    language === 'en'
                      ? 'bg-indigo-600 text-white font-bold shadow-sm'
                      : isLight
                        ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                        : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <UKFlag className="w-4 h-2.5" /> English
                </button>
                <button
                  onClick={() => onLanguageChange('cs')}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    language === 'cs'
                      ? 'bg-indigo-600 text-white font-bold shadow-sm'
                      : isLight
                        ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                        : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <CzechFlag className="w-4 h-2.5" /> Čeština
                </button>
              </div>
            </div>

            {/* Theme Selector */}
            <div className="space-y-1.5">
              <label className={`text-xs font-bold ${labelText}`}>{t('motyw')}</label>
              <div className={`grid grid-cols-4 gap-1.5 ${optionContainerBg}`}>
                {(['light', 'dark', 'midnight', 'gray'] as const).map((tVal) => (
                  <button
                    key={tVal}
                    onClick={() => onThemeChange(tVal)}
                    className={`py-1.5 text-[9px] font-semibold rounded-lg transition-all cursor-pointer truncate ${
                      theme === tVal
                        ? 'bg-indigo-600 text-white font-bold shadow-sm'
                        : isLight
                          ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                          : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tVal === 'light' 
                      ? t('motywJasny').split(' ')[0] 
                      : tVal === 'dark' 
                        ? t('motywCiemny').split(' ')[0] 
                        : tVal === 'midnight' 
                          ? 'AMOLED' 
                          : t('motywSzary').split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Font Selector */}
            <div className={`space-y-1.5 pt-1 border-t ${borderLight}`}>
              <label className={`text-xs font-bold ${labelText}`}>{t('czcionka')}</label>
              <p className={`text-[10px] leading-tight ${subText}`}>{t('wybierzCzcionke')}</p>
              <div className={`grid grid-cols-2 gap-1.5 ${optionContainerBg}`}>
                {([
                  { id: 'Sofia Sans', label: 'Sofia Sans' },
                  { id: 'Inter', label: 'Inter' },
                  { id: 'Outfit', label: 'Outfit' },
                  { id: 'Space Grotesk', label: 'Space Grotesk' },
                  { id: 'JetBrains Mono', label: 'Mono' },
                  { id: 'Lexend', label: 'Lexend' }
                ] as const).map((font) => (
                  <button
                    key={font.id}
                    onClick={() => onSelectedFontChange(font.id)}
                    className={`py-1 text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      selectedFont === font.id
                        ? 'bg-indigo-600 text-white font-bold shadow-md'
                        : isLight
                          ? 'text-slate-600 hover:text-indigo-600 hover:bg-slate-200/50'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
                    }`}
                    style={{ fontFamily: font.id }}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Box: Appearance & Tile style selection */}
        <div className={`border p-4 max-sm:px-4 max-sm:rounded-none max-sm:border-x-0 md:p-5 rounded-2xl space-y-4 ${cardBg}`}>
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${headingText}`}>
            <Layers className="h-4 w-4 text-indigo-500" />
            {t('podkladMapy')}
          </h3>
          <p className={`text-xs leading-relaxed ${subText}`}>
            {t('opisPodklad')}
          </p>

          <div className="space-y-2">
            <button
              onClick={() => onMapStyleChange('dark')}
              className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                mapStyle === 'dark'
                  ? isLight
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-sm'
                    : 'bg-indigo-950/20 border-indigo-500 text-indigo-400 shadow-md'
                  : isLight
                    ? 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 shadow-sm'
                    : `bg-slate-950/20 text-slate-400 ${buttonBorder}`
              }`}
            >
              <div>
                <span className="text-xs font-bold block">Cosmic Dark Matter</span>
                <span className="text-[9px] text-slate-500">Ciemny motyw, wysoki kontrast, idealny w nocy</span>
              </div>
              <div className="h-4 w-4 rounded-full border-2 border-indigo-500 flex items-center justify-center">
                {mapStyle === 'dark' && <div className="h-2 w-2 rounded-full bg-indigo-500"></div>}
              </div>
            </button>

            <button
              onClick={() => onMapStyleChange('light')}
              className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                mapStyle === 'light'
                  ? isLight
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-sm'
                    : 'bg-indigo-950/20 border-indigo-500 text-indigo-400 shadow-md'
                  : isLight
                    ? 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 shadow-sm'
                    : `bg-slate-950/20 text-slate-400 ${buttonBorder}`
              }`}
            >
              <div>
                <span className="text-xs font-bold block">CartoDB Positron</span>
                <span className="text-[9px] text-slate-500">Jasnoszary, bardzo przejrzysty styl transportowy</span>
              </div>
              <div className="h-4 w-4 rounded-full border-2 border-indigo-500 flex items-center justify-center">
                {mapStyle === 'light' && <div className="h-2 w-2 rounded-full bg-indigo-500"></div>}
              </div>
            </button>

            <button
              onClick={() => onMapStyleChange('osm')}
              className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                mapStyle === 'osm'
                  ? isLight
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-sm'
                    : 'bg-indigo-950/20 border-indigo-500 text-indigo-400 shadow-md'
                  : isLight
                    ? 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 shadow-sm'
                    : `bg-slate-950/20 text-slate-400 ${buttonBorder}`
              }`}
            >
              <div>
                <span className="text-xs font-bold block">OpenStreetMap Standard</span>
                <span className="text-[9px] text-slate-500">Klasyczny styl podkładu o wysokiej szczegółowości</span>
              </div>
              <div className="h-4 w-4 rounded-full border-2 border-indigo-500 flex items-center justify-center">
                {mapStyle === 'osm' && <div className="h-2 w-2 rounded-full bg-indigo-500"></div>}
              </div>
            </button>

            <button
              onClick={() => onMapStyleChange('dark_osm')}
              className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                mapStyle === 'dark_osm'
                  ? isLight
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-sm'
                    : 'bg-indigo-950/20 border-indigo-500 text-indigo-400 shadow-md'
                  : isLight
                    ? 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 shadow-sm'
                    : `bg-slate-950/20 text-slate-400 ${buttonBorder}`
              }`}
            >
              <div>
                <span className="text-xs font-bold block">Dark OpenStreetMap</span>
                <span className="text-[9px] text-slate-500">Ciemny podkład wektorowy oparty o dane OpenStreetMap</span>
              </div>
              <div className="h-4 w-4 rounded-full border-2 border-indigo-500 flex items-center justify-center">
                {mapStyle === 'dark_osm' && <div className="h-2 w-2 rounded-full bg-indigo-500"></div>}
              </div>
            </button>
          </div>
        </div>

        {/* Box: NEW PREFERENCES (Wizualizacje Znaczników) */}
        <div className={`border p-4 max-sm:px-4 max-sm:rounded-none max-sm:border-x-0 md:p-5 rounded-2xl space-y-4 md:col-span-2 ${cardBg}`}>
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center justify-between gap-2 ${headingText}`}>
            <span className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-indigo-500" />
              {t('kategoriaWizualna')}
            </span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-sm:gap-2">
            <ToggleCard
              title={t('okragleZnaczniki')}
              description={t('okragleZnacznikiOpis')}
              value={roundMarkers}
              onChange={onRoundMarkersChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('pokazujDymkiPojazdu')}
              description={t('pokazujDymkiPojazduOpis')}
              value={showVehicleLabels}
              onChange={onShowVehicleLabelsChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('disableVehiclePopup')}
              description={t('disableVehiclePopupOpis')}
              value={!!disableVehiclePopup}
              onChange={(val) => onDisableVehiclePopupChange?.(val)}
              isLight={isLight}
            />

            <ToggleCard
              title={t('hideSchedulesLiveVehicles')}
              description={t('hideSchedulesLiveVehiclesOpis')}
              value={!!hideSchedulesLiveVehicles}
              onChange={(val) => onHideSchedulesLiveVehiclesChange?.(val)}
              isLight={isLight}
            />

            <ToggleCard
              title={t('hideArrivalsAtTerminalStops')}
              description={t('hideArrivalsAtTerminalStopsOpis')}
              value={!!hideArrivalsAtTerminalStops}
              onChange={(val) => onHideArrivalsAtTerminalStopsChange?.(val)}
              isLight={isLight}
            />

            <ToggleCard
              title={t('hideDepartedDelay')}
              description={t('hideDepartedDelayOpis')}
              value={!!hideDepartedDelay}
              onChange={(val) => onHideDepartedDelayChange?.(val)}
              isLight={isLight}
            />

            <ToggleCard
              title={t('pokazujTaborowy')}
              description={t('pokazujTaborowyOpis')}
              value={showSideNumber}
              onChange={onShowSideNumberChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('pokazujBrygade')}
              description={t('pokazujBrygadeOpis')}
              value={showBrigadeNumber}
              onChange={onShowBrigadeNumberChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('pokazujBrygadePrzystanek')}
              description={t('pokazujBrygadePrzystanekOpis')}
              value={showBrigadeInStopPanel}
              onChange={onShowBrigadeInStopPanelChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('pokazujTaborowyPrzystanek')}
              description={t('pokazujTaborowyPrzystanekOpis')}
              value={showVehicleInStopPanel}
              onChange={onShowVehicleInStopPanelChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('pokazujOpoznienie')}
              description={t('pokazujOpoznienieOpis')}
              value={showDelay}
              onChange={onShowDelayChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('kolorGpsDelay')}
              description={t('kolorGpsDelayOpis')}
              value={colorMarkersByDelay}
              onChange={onColorMarkersByDelayChange}
              isLight={isLight}
              helpElement={
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowColorLegend(!showColorLegend);
                  }}
                  className={`p-0.5 rounded-full transition-all cursor-pointer ${
                    isLight ? 'text-indigo-600 hover:bg-slate-100' : 'text-indigo-400 hover:bg-slate-800'
                  }`}
                  title={t('legendaKolorow')}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              }
            />

            <ToggleCard
              title={t('nieMinimalizuj')}
              description={t('nieMinimalizujOpis')}
              value={dontMinimizeMarkers}
              onChange={onDontMinimizeMarkersChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('strefaUrzadzenia')}
              description={t('strefaUrzadzeniaOpis')}
              value={useDeviceTimeZone}
              onChange={onUseDeviceTimeZoneChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('odwroconaPunktualnosc')}
              description={t('odwroconaPunktualnoscOpis')}
              value={invertedPunctuality}
              onChange={onInvertedPunctualityChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('tylkoWybranyPojazd')}
              description={t('tylkoWybranyPojazdOpis')}
              value={showOnlySelectedVehicle}
              onChange={onShowOnlySelectedVehicleChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('horizontalScheduleLayout')}
              description={t('horizontalScheduleLayoutOpis')}
              value={horizontalScheduleLayout}
              onChange={onHorizontalScheduleLayoutChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('hideStopNamesInRoutePanel')}
              description={t('hideStopNamesInRoutePanelOpis')}
              value={hideStopNamesInRoutePanel}
              onChange={onHideStopNamesInRoutePanelChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('showRouteStopLabels')}
              description={t('showRouteStopLabelsOpis')}
              value={showRouteStopLabels}
              onChange={(val) => onShowRouteStopLabelsChange?.(val)}
              isLight={isLight}
            />

            <ToggleCard
              title={t('useDelayColorForEverything')}
              description={t('useDelayColorForEverythingOpis')}
              value={useDelayColorForEverything}
              onChange={onUseDelayColorForEverythingChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('useDelayColorForPanel')}
              description={t('useDelayColorForPanelOpis')}
              value={useDelayColorForPanel}
              onChange={onUseDelayColorForPanelChange}
              isLight={isLight}
            />

            <ToggleCard
              title={t('useDelayColorForRoute')}
              description={t('useDelayColorForRouteOpis')}
              value={useDelayColorForRoute}
              onChange={onUseDelayColorForRouteChange}
              isLight={isLight}
            />
          </div>

          {/* Live Marker Preview (Podgląd Kafelka) */}
          <div className={`p-4 rounded-xl mt-4 space-y-3 border transition-all ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-800/60'
          }`}>
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-indigo-400 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                <Palette className="h-4 w-4" />
                {language === 'pl' ? 'Podgląd znacznika na żywo' : 'Live Marker Preview'}
              </h4>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setPreviewType('bus')}
                  className={`px-2 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                    previewType === 'bus'
                      ? 'bg-rose-600 text-white'
                      : isLight
                        ? 'bg-slate-200 text-slate-550 border border-slate-300'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {language === 'pl' ? 'Autobus (115)' : 'Bus (115)'}
                </button>
                <button
                  onClick={() => setPreviewType('tram')}
                  className={`px-2 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                    previewType === 'tram'
                      ? 'bg-amber-500 text-slate-950'
                      : isLight
                        ? 'bg-slate-200 text-slate-550 border border-slate-300'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {language === 'pl' ? 'Tramwaj (8)' : 'Tram (8)'}
                </button>
                <button
                  onClick={() => setPreviewType('night')}
                  className={`px-2 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                    previewType === 'night'
                      ? 'bg-zinc-900 text-white border border-zinc-700'
                      : isLight
                        ? 'bg-slate-200 text-slate-550 border border-slate-300'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {language === 'pl' ? 'Nocny (N1)' : 'Night (N1)'}
                </button>
                <button
                  onClick={() => setPreviewType('seasonal')}
                  className={`px-2 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                    previewType === 'seasonal'
                      ? 'bg-sky-500 text-slate-950'
                      : isLight
                        ? 'bg-slate-200 text-slate-550 border border-slate-300'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {language === 'pl' ? 'Sezonowy (60)' : 'Seasonal (60)'}
                </button>
              </div>
            </div>

            {/* Simulated Map Canvas */}
            <div className={`relative h-24 rounded-lg flex items-center justify-center overflow-hidden border transition-all ${isLight ? 'bg-slate-100/60 border-slate-200' : 'bg-slate-950/60 border-slate-850'}`} style={{ backgroundImage: `radial-gradient(circle, ${isLight ? '#cbd5e1' : '#334155'} 1px, transparent 1px)`, backgroundSize: '16px 16px' }}>
              <div className="absolute top-1.5 left-2 text-[8px] font-mono text-slate-500">
                {language === 'pl' ? 'Podgląd na wirtualnej mapie' : 'Virtual map grid preview'}
              </div>

              {/* Centered Rendered Marker */}
              {roundMarkers ? (
                // Round Teardrop Marker Preview
                <div className="relative flex flex-col items-center justify-center transition-all duration-200">
                  {/* Curved Wi-Fi GPS waves behind droplet */}
                  <div className="absolute w-12 h-12 -top-3.5 flex items-center justify-center pointer-events-none select-none z-0 opacity-40">
                    <svg className="w-9 h-9 animate-pulse" style={{ color: markerColor }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M5 12a10 10 0 0 1 14 0" />
                      <path d="M8.5 15.5a5 5 0 0 1 7 0" />
                      <path d="M12 19h.01" />
                    </svg>
                  </div>

                  {/* Glowing Aura */}
                  <div className="absolute h-9 w-9 rounded-full animate-pulse blur-sm pointer-events-none" style={{ backgroundColor: markerColor, opacity: 0.35 }}></div>
                  
                  {/* Teardrop shape pin pointing in the direction of travel */}
                  <div className="relative w-9.5 h-9.5 flex items-center justify-center z-10">
                    {/* Shadow layer rotated/translated underneath the pin */}
                    <div 
                      className="absolute inset-0 bg-black/35 blur-[2.2px]" 
                      style={{ 
                        borderRadius: '50% 50% 50% 0', 
                        transform: 'rotate(180deg) translate(2px, 2px)' 
                      }}
                    ></div>
                    
                    {/* Background droplet with darker border */}
                    <div 
                      className="absolute inset-0 border-[2.8px]" 
                      style={{ 
                        borderRadius: '50% 50% 50% 0', 
                        backgroundColor: markerColor, 
                        borderColor: darkenColor(markerColor, 22), 
                        transform: 'rotate(180deg)' // Simulated 45deg angle (45 + 135 = 180)
                      }}
                    ></div>
                    
                    {/* Upright line name text inside */}
                    <div className="absolute inset-0 flex items-center justify-center font-black font-display text-[12px] text-white tracking-tight select-none z-10">
                      {previewType === 'bus' ? '115' : previewType === 'tram' ? '8' : previewType === 'night' ? 'N1' : '60'}
                    </div>
                  </div>

                  {/* Label block below droplet */}
                  {(showSideNumber || showBrigadeNumber || showDelay) && (
                    <div className="mt-1.5 px-1.5 py-0.5 bg-slate-950/95 border border-slate-800 rounded-md text-[8px] font-mono text-white flex gap-1 items-center justify-center whitespace-nowrap shadow-md z-15">
                      {showSideNumber && <span className="text-slate-300 font-bold">#3016</span>}
                      {showBrigadeNumber && <span className="text-indigo-300">B:4</span>}
                      {showDelay && <span className={delayColorText}>{delayTextShort}</span>}
                    </div>
                  )}
                </div>
              ) : (
                // Detailed Pill Preview (Perfect dynamic scale and auto-expanding width)
                <div className="relative flex flex-col items-center justify-center">
                  {/* Glowing Aura */}
                  <div className="absolute w-8 h-8 rounded-full animate-pulse blur-sm scale-125 pointer-events-none" style={{ backgroundColor: markerColor, opacity: 0.35 }}></div>
                  
                  {/* Outer vehicle pill - fully self-expanding! */}
                  <div className="relative flex items-center justify-center gap-1.5 shadow-2xl text-white h-[22px] px-2 rounded-lg text-[9px] font-extrabold whitespace-nowrap border border-white/10 hover:scale-105 z-10" style={{ backgroundColor: markerColor }}>
                    {/* Arrow (rotated directly on SVG for high compatibility) */}
                    <div className="flex items-center justify-center shrink-0">
                      <svg className="h-3 w-3 text-white transition-transform duration-300" style={{ transform: 'rotate(45deg)', transformOrigin: 'center' }} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <polyline points="19 12 12 5 5 12"></polyline>
                      </svg>
                    </div>
                    
                    {/* Vehicle Icon */}
                    <div className="flex items-center justify-center shrink-0">
                      {previewType === 'tram' ? (
                        <svg className="h-[15px] w-[15px] text-white shrink-0" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                          <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                        </svg>
                      ) : (
                        <i className="fa-solid fa-bus-simple text-white text-[10px] shrink-0"></i>
                      )}
                    </div>
                    
                    {/* Text content containing Line / Brigade / Delay */}
                    <span className="font-extrabold font-sans text-[10px] leading-none select-none flex items-center">
                      <span>{previewType === 'bus' ? '115' : previewType === 'tram' ? '8' : previewType === 'night' ? 'N1' : '60'}</span>
                      {showBrigadeNumber && <><span className="opacity-60 mx-0.5">/</span><span>4</span></>}
                      {showDelay && <><span className="opacity-60 mx-0.5">/</span><span className={`${delayColorText} font-black`}>{delayTextShort}</span></>}
                    </span>
                  </div>
                  {showSideNumber && (
                    <div className="text-[9px] font-extrabold text-white tracking-tight pointer-events-none select-none whitespace-nowrap mt-0.5" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,1)' }}>
                      #3016
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Delay controls to show color behavior */}
            <div className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border text-[10px] transition-all ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/20 border-slate-800/30'
            }`}>
              <span className={`font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{language === 'pl' ? 'Symuluj status opóźnienia:' : 'Simulate delay status:'}</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setSimulatedDelay(0)}
                  className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
                    simulatedDelay === 0
                      ? isLight
                        ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : isLight
                        ? 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                        : 'bg-slate-800 text-slate-500 hover:bg-slate-750'
                  }`}
                >
                  {language === 'pl' ? 'O czasie (0m)' : 'On time (0m)'}
                </button>
                <button
                  onClick={() => setSimulatedDelay(4)}
                  className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
                    simulatedDelay > 2
                      ? isLight
                        ? 'bg-rose-100 text-rose-700 border border-rose-200'
                        : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      : isLight
                        ? 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                        : 'bg-slate-800 text-slate-500 hover:bg-slate-750'
                  }`}
                >
                  {language === 'pl' ? 'Spóźniony (+4m)' : 'Delayed (+4m)'}
                </button>
                <button
                  onClick={() => setSimulatedDelay(-3)}
                  className={`px-2 py-0.5 rounded transition-all cursor-pointer font-bold ${
                    simulatedDelay < 0
                      ? isLight
                        ? 'bg-sky-100 text-sky-700 border border-sky-200'
                        : 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
                      : isLight
                        ? 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                        : 'bg-slate-800 text-slate-500 hover:bg-slate-750'
                  }`}
                >
                  {language === 'pl' ? 'Przyśpieszony (-3m)' : 'Speedup (-3m)'}
                </button>
              </div>
            </div>
          </div>

          {/* Custom Tram & Bus Colors Pickers */}
          <div className={`p-4 rounded-xl border mt-4 space-y-3.5 transition-all ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/60'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                {language === 'pl' ? 'Własne kolory pojazdów' : 'Custom vehicle colors'}
              </span>
              <button
                onClick={() => {
                  setTempTramColor('#F7941F');
                  setTempBusColor('#bd202e');
                  setTempNightColor('#000000');
                  setTempSeasonalColor('#38bdf8');
                  if (typeof window !== 'undefined') {
                    localStorage.setItem('custom_tram_color', '#F7941F');
                    localStorage.setItem('custom_bus_color', '#bd202e');
                    localStorage.setItem('custom_night_color', '#000000');
                    localStorage.setItem('custom_seasonal_color', '#38bdf8');
                    const d = new Date();
                    d.setTime(d.getTime() + (365 * 24 * 60 * 60 * 1000));
                    document.cookie = `custom_tram_color=${encodeURIComponent('#F7941F')};expires=${d.toUTCString()};path=/;SameSite=Lax`;
                    document.cookie = `custom_bus_color=${encodeURIComponent('#bd202e')};expires=${d.toUTCString()};path=/;SameSite=Lax`;
                    document.cookie = `custom_night_color=${encodeURIComponent('#000000')};expires=${d.toUTCString()};path=/;SameSite=Lax`;
                    document.cookie = `custom_seasonal_color=${encodeURIComponent('#38bdf8')};expires=${d.toUTCString()};path=/;SameSite=Lax`;
                  }
                  if (onVehicleColorsChange) {
                    onVehicleColorsChange('#F7941F', '#bd202e', '#000000', '#38bdf8');
                  }
                  setColorSaveSuccess(true);
                  setTimeout(() => setColorSaveSuccess(false), 3000);
                }}
                className={`text-[11px] font-black px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border hover:scale-[1.02] active:scale-[0.98] ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-black shadow-sm'
                    : 'bg-slate-900 hover:bg-slate-850 border-slate-800 text-slate-300 hover:text-white shadow-sm'
                }`}
                title={language === 'pl' ? 'Przywróć oryginalne kolory pojazdów' : 'Restore original vehicle colors'}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{language === 'pl' ? 'Powrót do oryginalnych' : 'Restore original colors'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Tram Color */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 block">
                  {language === 'pl' ? 'Tramwaje' : 'Trams'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tempTramColor}
                    onChange={(e) => setTempTramColor(e.target.value)}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={tempTramColor}
                    onChange={(e) => setTempTramColor(e.target.value)}
                    className={`flex-1 min-w-0 border rounded px-2 py-1 text-[11px] font-mono text-center ${
                      isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-900 border-slate-800 text-white'
                    }`}
                  />
                </div>
              </div>
              
              {/* Bus Color */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 block">
                  {language === 'pl' ? 'Autobusy' : 'Buses'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tempBusColor}
                    onChange={(e) => setTempBusColor(e.target.value)}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={tempBusColor}
                    onChange={(e) => setTempBusColor(e.target.value)}
                    className={`flex-1 min-w-0 border rounded px-2 py-1 text-[11px] font-mono text-center ${
                      isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-900 border-slate-800 text-white'
                    }`}
                  />
                </div>
              </div>

              {/* Night Lines Color */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 block">
                  {language === 'pl' ? 'Linie nocne' : 'Night lines'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tempNightColor}
                    onChange={(e) => setTempNightColor(e.target.value)}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={tempNightColor}
                    onChange={(e) => setTempNightColor(e.target.value)}
                    className={`flex-1 min-w-0 border rounded px-2 py-1 text-[11px] font-mono text-center ${
                      isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-900 border-slate-800 text-white'
                    }`}
                  />
                </div>
              </div>

              {/* Seasonal Lines Color */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 block">
                  {language === 'pl' ? 'Linie sezonowe' : 'Seasonal lines'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tempSeasonalColor}
                    onChange={(e) => setTempSeasonalColor(e.target.value)}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={tempSeasonalColor}
                    onChange={(e) => setTempSeasonalColor(e.target.value)}
                    className={`flex-1 min-w-0 border rounded px-2 py-1 text-[11px] font-mono text-center ${
                      isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-900 border-slate-800 text-white'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Save Button & Confirmation Toast - only visible when color code actually changed or upon save */}
            {((tempTramColor !== customTramColorProp || tempBusColor !== customBusColorProp || tempNightColor !== customNightColorProp || tempSeasonalColor !== customSeasonalColorProp) || colorSaveSuccess) && (
              <div className="flex flex-col items-center justify-center pt-2 gap-2 w-full animate-fade-in">
                {(tempTramColor !== customTramColorProp || tempBusColor !== customBusColorProp || tempNightColor !== customNightColorProp || tempSeasonalColor !== customSeasonalColorProp) && (
                  <button
                    onClick={handleSaveVehicleColors}
                    className="w-full py-3 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-wider transition-all shadow-lg hover:shadow-indigo-500/25 active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Check className="h-4 w-4" />
                    <span>{language === 'pl' ? 'Zapisz kolory' : 'Save colors'}</span>
                  </button>
                )}

                {colorSaveSuccess && (
                  <div className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold animate-fade-in text-center">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{language === 'pl' ? 'Zapisano kolory pojazdów!' : 'Vehicle colors saved!'}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Color Legend Help Block */}
          {showColorLegend && (
            <div className={`p-4 rounded-xl mt-3 space-y-3 text-xs animate-fade-in shadow-2xl border transition-all ${
              isLight 
                ? 'bg-slate-50 border-slate-200 text-slate-700' 
                : 'bg-slate-950 border-slate-850 text-slate-300'
            }`}>
              <h4 className={`font-bold flex items-center gap-1.5 ${isLight ? 'text-indigo-650' : 'text-indigo-400'}`}>
                <HelpCircle className="h-4 w-4" />
                {t('legendaKolorow')}
              </h4>
              <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {language === 'pl' 
                  ? 'W trybie kolorowania opóźnień, znaczniki przyjmują barwy na podstawie dokładnego opóźnienia w minutach:' 
                  : 'In delay coloring mode, markers are colored based on precise delay minutes:'}
              </p>
              
              <div className="space-y-1.5 pt-1">
                {/* 1. Brak danych */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#64748b] shrink-0"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Brak danych' : 'No data'}
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                    {language === 'pl' ? 'Brak informacji' : 'No delay details'}
                  </span>
                </div>

                {/* 2. Od 2 min przyspieszenia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#2563eb] shrink-0"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Przyśpieszony (dużo)' : 'Very early'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-blue-700 bg-blue-50 border-blue-200' 
                      : 'text-blue-400 bg-blue-500/10 border-blue-500/20'
                  }`}>
                    &lt;= -2 min
                  </span>
                </div>

                {/* 3. Do 2 min przyspieszenia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#38bdf8] shrink-0"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Przyśpieszony (mało)' : 'Slightly early'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-sky-700 bg-sky-50 border-sky-200' 
                      : 'text-sky-400 bg-sky-500/10 border-sky-500/20'
                  }`}>
                    -2 do 0 min
                  </span>
                </div>

                {/* 4. Punktualny */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#10b981] shrink-0 animate-pulse"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Punktualny' : 'On time'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                      : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                  }`}>
                    0 do 2 min
                  </span>
                </div>

                {/* 5. Od 2 do 5 min opóźnienia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#eab308] shrink-0"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Opóźniony (mało)' : 'Slightly delayed'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-yellow-800 bg-yellow-50 border-yellow-250' 
                      : 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
                  }`}>
                    2 do 5 min
                  </span>
                </div>

                {/* 6. Od 5 do 10 min opóźnienia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#f97316] shrink-0"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Opóźniony (średnio)' : 'Moderately delayed'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-orange-700 bg-orange-50 border-orange-200' 
                      : 'text-orange-400 bg-orange-500/10 border-orange-500/20'
                  }`}>
                    5 do 10 min
                  </span>
                </div>

                {/* 7. Od 10 do 14 min opóźnienia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#ef4444] shrink-0 animate-bounce"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Opóźniony (bardzo)' : 'Highly delayed'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-red-700 bg-red-50 border-red-200' 
                      : 'text-red-400 bg-red-500/10 border-red-500/20'
                  }`}>
                    10 do 14 min
                  </span>
                </div>

                {/* 8. Od 15 do 19 min opóźnienia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#991b1b] shrink-0 animate-pulse"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Opóźniony (krytycznie)' : 'Critically delayed'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-red-900 bg-red-50 border-red-300' 
                      : 'text-red-650 bg-red-950/10 border-red-900/20'
                  }`}>
                    15 do 19 min
                  </span>
                </div>

                {/* 9. Od 20 do 25 min opóźnienia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#800020] shrink-0"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Opóźniony (ekstremalnie)' : 'Extremely delayed'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-rose-900 bg-rose-50 border-rose-200' 
                      : 'text-[#800020] bg-rose-950/10 border-rose-900/20'
                  }`}>
                    20 do 25 min
                  </span>
                </div>

                {/* 10. Powyżej 26 min opóźnienia */}
                <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border transition-all ${
                  isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800/30'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#000000] shrink-0 border border-slate-300 dark:border-slate-700"></span>
                    <span className={`font-medium text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {language === 'pl' ? 'Katastrofalne opóźnienie' : 'Catastrophic delay'}
                    </span>
                  </div>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isLight 
                      ? 'text-slate-900 bg-slate-200 border-slate-300' 
                      : 'text-slate-100 bg-black border-zinc-750'
                  }`}>
                    &gt;= 26 min
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>





        {/* Box: Developer Diagnostics (Ustawienia deweloperskie i diagnostyka API) */}
        <div className={`border p-4 max-sm:px-4 max-sm:rounded-none max-sm:border-x-0 md:p-5 rounded-2xl space-y-4 md:col-span-2 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${headingText}`}>
              <RefreshCw className="h-4 w-4 text-emerald-500 animate-spin-slow" />
              {language === 'pl' ? 'Diagnostyka i Integracja API' : 'API Diagnostics & Integration'}
            </h3>
            <button
              onClick={checkApis}
              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <RefreshCw className="h-3 w-3" />
              {language === 'pl' ? 'Uruchom test' : 'Run Diagnostics'}
            </button>
          </div>

          <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            {language === 'pl' 
              ? 'Status i statystyki pobierania oficjalnych zestawów danych z europejskich serwerów GTFS/API oraz wewnętrznych proxy aplikacji.' 
              : 'Statistical analysis and load performance of official transit datasets sourced directly from European municipal GTFS/API feeds and application proxies.'}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
            {apiStatuses.map((api, idx) => (
              <div 
                key={idx} 
                className={`flex flex-col p-3 rounded-xl border shadow-inner ${
                  isLight ? 'bg-slate-50 border-slate-200/80' : 'bg-slate-950/50 border-slate-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {api.status === 'success' && (
                      <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981] shrink-0"></span>
                    )}
                    {api.status === 'loading' && (
                      <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0"></span>
                    )}
                    {api.status === 'error' && (
                      <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0"></span>
                    )}
                    {api.status === 'idle' && (
                      <span className="h-2 w-2 rounded-full bg-slate-600 shrink-0"></span>
                    )}
                    <span className={`text-xs font-bold truncate ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>{api.name}</span>
                  </div>
                  
                  {api.status === 'success' && (
                    <span className="text-[10px] font-mono font-bold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 whitespace-nowrap shrink-0">
                      {language === 'pl' ? 'Załadowano' : 'Loaded'}
                    </span>
                  )}
                  {api.status === 'loading' && (
                    <span className="text-[10px] font-mono text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 whitespace-nowrap shrink-0">
                      {language === 'pl' ? 'Pobieranie...' : 'Fetching...'}
                    </span>
                  )}
                  {api.status === 'error' && (
                    <span className="text-[10px] font-mono text-rose-600 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20 whitespace-nowrap shrink-0">
                      {language === 'pl' ? 'Błąd' : 'Error'}
                    </span>
                  )}
                  {api.status === 'idle' && (
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-750 whitespace-nowrap shrink-0">
                      {language === 'pl' ? 'Oczekiwanie' : 'Idle'}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 space-y-1">
                  <span className={`text-[9px] leading-tight block ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>{api.desc}</span>
                  <div className="flex items-center justify-between text-[9px] font-mono text-indigo-500 hover:text-indigo-600 transition-colors pt-0.5">
                    <span className="truncate max-w-[200px]" title={api.url}>{api.url}</span>
                    {api.status === 'success' && (
                      <span className={`shrink-0 font-sans font-bold ml-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {api.loadedCount} / {api.totalCount} {language === 'pl' ? 'obiektów' : 'objects'}
                      </span>
                    )}
                    {api.status === 'error' && (
                      <span className="text-rose-500 font-sans font-bold shrink-0 truncate max-w-[120px]" title={api.errorMsg}>
                        {api.errorMsg || 'Failed'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Footer / About Section */}
      <footer className={`mt-10 border-t pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs ${
        isLight ? 'border-slate-200 text-slate-500' : 'border-slate-850 text-slate-400'
      } max-w-5xl w-full`}>
        <div className="flex items-center gap-2">
          <Heart className="h-3 w-3 text-rose-500 fill-rose-500 animate-pulse" />
          <span className="font-extrabold tracking-wide uppercase">created by konrad</span>
        </div>
        
        <div className="flex flex-wrap justify-center md:justify-end gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-500 items-center">
          {onOpenChangelog ? (
            <button
              type="button"
              onClick={onOpenChangelog}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer active:scale-95 touch-manipulation hover:scale-[1.02] ${
                isLight 
                  ? 'bg-indigo-50 hover:bg-indigo-100/80 border-indigo-200 text-indigo-700' 
                  : 'bg-indigo-500/10 hover:bg-indigo-500/20 border-indigo-500/30 text-indigo-300'
              }`}
              title={language === 'pl' ? 'Otwórz dziennik zmian (Changelog)' : 'Open Changelog'}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500 animate-pulse shrink-0" />
              <span>{t('oProgramie')}:</span>
              <span className={`px-1.5 py-0.5 rounded font-mono font-black text-[9px] ${
                isLight ? 'bg-indigo-200/70 text-indigo-900' : 'bg-indigo-500/30 text-indigo-200'
              }`}>
                v{changelogVersion || '1.0.0 alpha'}
              </span>
            </button>
          ) : (
            <span>{t('oProgramie')}: <span className="font-semibold text-slate-400">V1.0.0 alpha</span></span>
          )}
          <span className="hidden md:inline text-slate-700">•</span>
          <span>Europe/Warsaw (UTC+1)</span>
          <span className="hidden md:inline text-slate-700">•</span>
          <span>© OSM contributors</span>
        </div>
      </footer>

    </div>
  );
}
