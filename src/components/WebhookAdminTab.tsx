import React, { useState, useEffect } from 'react';
import { 
  Send, Check, AlertCircle, Copy, Download, RefreshCw, Activity, 
  ExternalLink, FileJson, Link2, CheckCircle2, XCircle, Camera, Image as ImageIcon,
  Layers, ShieldCheck, Sparkles, Trash2
} from 'lucide-react';
import { rtdb, telegramRtdb } from '../firebase';
import { ref, get as dbGet, set as dbSet, remove as dbRemove } from 'firebase/database';

interface WebhookAdminTabProps {
  isLight: boolean;
  cardBg: string;
  textHeading: string;
  textSub: string;
  language?: 'pl' | 'en' | 'cs';
  coWyjechaloDates: string[];
  selectedCoWyjechaloDate: string;
  onSelectCoWyjechaloDate: (date: string) => void;
  onDeleteCoWyjechaloDate?: (date: string) => void;
  onRefreshDates?: () => void;
}

export function WebhookAdminTab({
  isLight,
  cardBg,
  textHeading,
  textSub,
  language = 'pl',
  coWyjechaloDates,
  selectedCoWyjechaloDate,
  onSelectCoWyjechaloDate,
  onDeleteCoWyjechaloDate,
  onRefreshDates
}: WebhookAdminTabProps) {
  // Sub-tab selection: 'dispatch' (Co Wyjechało) vs 'photos' (Zdjęcia Taboru / Fotografowie)
  const [activeSubTab, setActiveSubTab] = useState<'dispatch' | 'photos'>('dispatch');

  // Webhook 1: "Co Wyjechało" Webhook URL state
  const [dispatchWebhookUrl, setDispatchWebhookUrl] = useState<string>(() => {
    return localStorage.getItem('albatrosova_discord_webhook') || '';
  });
  const [dispatchSaveStatus, setDispatchSaveStatus] = useState<string | null>(null);
  const [dispatchTestStatus, setDispatchTestStatus] = useState<{ type: 'loading' | 'success' | 'error'; message: string } | null>(null);

  // Webhook 2: "Zdjęcia Taboru / Fotografowie" Webhook URL state (Incoming Uploads)
  const [photosWebhookUrl, setPhotosWebhookUrl] = useState<string>(() => {
    return localStorage.getItem('albatrosova_discord_photos_webhook') || '';
  });
  const [photosSaveStatus, setPhotosSaveStatus] = useState<string | null>(null);
  const [photosTestStatus, setPhotosTestStatus] = useState<{ type: 'loading' | 'success' | 'error'; message: string } | null>(null);

  // Webhook 3: "Kanał #1: Zdjęcia Dodane" (Approved Channel Webhook)
  const [approvedWebhookUrl, setApprovedWebhookUrl] = useState<string>(() => {
    return localStorage.getItem('albatrosova_discord_photos_approved_webhook') || '';
  });
  const [approvedSaveStatus, setApprovedSaveStatus] = useState<string | null>(null);
  const [approvedTestStatus, setApprovedTestStatus] = useState<{ type: 'loading' | 'success' | 'error'; message: string } | null>(null);

  // Webhook 4: "Kanał #2: Zdjęcia Odrzucone" (Rejected Channel Webhook)
  const [rejectedWebhookUrl, setRejectedWebhookUrl] = useState<string>(() => {
    return localStorage.getItem('albatrosova_discord_photos_rejected_webhook') || '';
  });
  const [rejectedSaveStatus, setRejectedSaveStatus] = useState<string | null>(null);
  const [rejectedTestStatus, setRejectedTestStatus] = useState<{ type: 'loading' | 'success' | 'error'; message: string } | null>(null);

  // Co wyjechało day data state
  const [cwData, setCwData] = useState<any[]>([]);
  const [cwLoading, setCwLoading] = useState<boolean>(false);
  const [cwError, setCwError] = useState<string | null>(null);

  // Sending to Discord status for Co Wyjechało
  const [sendStatus, setSendStatus] = useState<{ type: 'loading' | 'success' | 'error'; message: string } | null>(null);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  // Auto Archive Older Days
  const [autoArchiveStatus, setAutoArchiveStatus] = useState<{ active: boolean; current?: string; completedCount: number; total: number; logs: string[] }>({ active: false, completedCount: 0, total: 0, logs: [] });
  const [hasRunAutoArchive, setHasRunAutoArchive] = useState(false);

  // Helper text translation
  const st = (pl: string, en: string, cs?: string) => {
    if (language === 'cs') return cs || en;
    if (language === 'en') return en;
    return pl;
  };

  // Load both Webhook URLs from Firebase on mount
  useEffect(() => {
    const loadWebhooksFromFirebase = async () => {
      try {
        // Load Dispatch / Co Wyjechało Webhook
        const liveRef = ref(telegramRtdb, 'live_notifications/discord_webhook');
        const snap = await dbGet(liveRef);
        if (snap.exists() && snap.val()?.url) {
          const val = snap.val().url.trim();
          setDispatchWebhookUrl(val);
          localStorage.setItem('albatrosova_discord_webhook', val);
        }

        // Load Photos Webhook
        const photosRef = ref(telegramRtdb, 'live_notifications/discord_photos_webhook');
        const photosSnap = await dbGet(photosRef);
        if (photosSnap.exists() && photosSnap.val()?.url) {
          const pVal = photosSnap.val().url.trim();
          setPhotosWebhookUrl(pVal);
          localStorage.setItem('albatrosova_discord_photos_webhook', pVal);
        }

        // Load Channel 1: Approved Photos Webhook
        const approvedRef = ref(telegramRtdb, 'live_notifications/discord_photos_approved_webhook');
        const approvedSnap = await dbGet(approvedRef);
        if (approvedSnap.exists() && approvedSnap.val()?.url) {
          const aVal = approvedSnap.val().url.trim();
          setApprovedWebhookUrl(aVal);
          localStorage.setItem('albatrosova_discord_photos_approved_webhook', aVal);
        }

        // Load Channel 2: Rejected Photos Webhook
        const rejectedRef = ref(telegramRtdb, 'live_notifications/discord_photos_rejected_webhook');
        const rejectedSnap = await dbGet(rejectedRef);
        if (rejectedSnap.exists() && rejectedSnap.val()?.url) {
          const rVal = rejectedSnap.val().url.trim();
          setRejectedWebhookUrl(rVal);
          localStorage.setItem('albatrosova_discord_photos_rejected_webhook', rVal);
        }
      } catch (err) {
        console.warn('Could not load webhooks from Firebase:', err);
      }
    };
    loadWebhooksFromFirebase();
  }, []);

  // Fetch co_wyjechalo day data whenever selectedCoWyjechaloDate changes
  useEffect(() => {
    if (!selectedCoWyjechaloDate) {
      setCwData([]);
      return;
    }

    let isMounted = true;
    setCwLoading(true);
    setCwError(null);

    const fetchDay = async () => {
      try {
        const pathRef = ref(rtdb, `co_wyjechalo/${selectedCoWyjechaloDate}`);
        const snap = await dbGet(pathRef);
        if (!isMounted) return;

        if (snap.exists()) {
          const val = snap.val();
          const raw = Array.isArray(val) ? val : (val?.vehicles || (typeof val === 'object' ? Object.values(val) : []));
          if (Array.isArray(raw)) {
            setCwData(raw.filter(Boolean));
          } else {
            setCwData([]);
          }
        } else {
          setCwData([]);
        }
      } catch (err: any) {
        if (!isMounted) return;
        console.error('Error loading co_wyjechalo for webhook:', err);
        setCwError(err.message || 'Błąd ładowania danych z bazy');
        setCwData([]);
      } finally {
        if (isMounted) setCwLoading(false);
      }
    };

    fetchDay();

    return () => {
      isMounted = false;
    };
  }, [selectedCoWyjechaloDate]);

  // Automatic archiving & cleanup of days older than 10 days
  useEffect(() => {
    if (hasRunAutoArchive || !dispatchWebhookUrl || !coWyjechaloDates || coWyjechaloDates.length === 0) return;

    const oldDates = coWyjechaloDates.filter(d => {
      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const dateToCompare = new Date(d);
        if (isNaN(dateToCompare.getTime())) return false;
        const diffTime = today.getTime() - dateToCompare.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        return diffDays > 10;
      } catch (e) {
        return false;
      }
    });

    if (oldDates.length === 0) {
      setHasRunAutoArchive(true);
      return;
    }

    setHasRunAutoArchive(true); // run only once

    const runArchive = async () => {
      setAutoArchiveStatus({
        active: true,
        completedCount: 0,
        total: oldDates.length,
        logs: [`[AUTO ARCHIVE] Wykryto ${oldDates.length} dni starszych niż 10 dni do archiwizacji.`]
      });

      for (let i = 0; i < oldDates.length; i++) {
        const dateStr = oldDates[i];
        setAutoArchiveStatus(prev => ({
          ...prev,
          current: dateStr,
          logs: [...prev.logs, `Archiwizowanie dnia ${dateStr}...`]
        }));

        try {
          // 1. Fetch day data
          const snap = await dbGet(ref(rtdb, `co_wyjechalo/${dateStr}`));
          let vehicles: any[] = [];
          if (snap.exists()) {
            const val = snap.val();
            const raw = Array.isArray(val) ? val : (val?.vehicles || (typeof val === 'object' ? Object.values(val) : []));
            if (Array.isArray(raw)) {
              vehicles = raw.filter(Boolean);
            }
          }

          // 2. Archive to Discord
          let webhookSuccess = true;
          if (vehicles.length > 0) {
            const jsonString = JSON.stringify(vehicles, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const fileName = `co_wyjechalo_${dateStr}_archived.json`;

            const tramCount = vehicles.filter((v: any) => v.type === 'tram' || v.vehicleType === 'tram').length;
            const busCount = vehicles.filter((v: any) => v.type === 'bus' || v.vehicleType === 'bus').length;
            const trainCount = vehicles.filter((v: any) => v.type === 'train' || v.vehicleType === 'train').length;

            const payload = {
              content: `📂 **AUTOMATYCZNA ARCHIWIZACJA "Co Wyjechało" - Dzień ${dateStr} (starszy niż 10 dni)**`,
              embeds: [
                {
                  title: `📦 Automatyczne Archiwum Aktywności Pojazdów`,
                  description: `Z powodu przekroczenia limitu 10 dni, system dokonał automatycznej archiwizacji danych dla dnia **${dateStr}**.\n\n` +
                    `• **Łącznie pojazdów:** \`${vehicles.length}\`\n` +
                    `• **Tramwaje:** \`${tramCount}\` | **Autobusy:** \`${busCount}\`${trainCount > 0 ? ` | **Pociągi:** \`${trainCount}\`` : ''}\n` +
                    `• **Status bazy:** Dane pomyślnie zgrane na Discord i usunięte z Firebase RTDB.`,
                  color: 0x2563eb, // Vibrant blue
                  footer: {
                    text: 'System Albatrosova Live • Automatyczna Archiwizacja Bazy'
                  },
                  timestamp: new Date().toISOString()
                }
              ]
            };

            const formData = new FormData();
            formData.append('payload_json', JSON.stringify(payload));
            formData.append('file', blob, fileName);

            const res = await fetch(dispatchWebhookUrl.trim(), {
              method: 'POST',
              body: formData
            });

            if (!res.ok && res.status !== 204) {
              webhookSuccess = false;
              const text = await res.text().catch(() => '');
              console.error(`Auto-archive discord send error for date ${dateStr}:`, text);
            }
          }

          if (webhookSuccess) {
            // 3. Delete from Firebase
            await dbRemove(ref(rtdb, `co_wyjechalo/${dateStr}`));
            await dbRemove(ref(rtdb, `co_wyjechalo_dates/${dateStr}`));

            setAutoArchiveStatus(prev => ({
              ...prev,
              completedCount: prev.completedCount + 1,
              logs: [...prev.logs, `✅ Dzień ${dateStr} pomyślnie zarchiwizowany i usunięty z Firebase.`]
            }));
          } else {
            setAutoArchiveStatus(prev => ({
              ...prev,
              logs: [...prev.logs, `❌ Nie udało się wysłać dnia ${dateStr} na Discord. Pomijanie usuwania.`]
            }));
          }
        } catch (err: any) {
          console.error(`Error auto archiving date ${dateStr}:`, err);
          setAutoArchiveStatus(prev => ({
            ...prev,
            logs: [...prev.logs, `❌ Błąd podczas archiwizacji ${dateStr}: ${err.message}`]
          }));
        }
      }

      setAutoArchiveStatus(prev => ({
        ...prev,
        current: undefined,
        logs: [...prev.logs, `Ukończono proces archiwizacji. Synchronizacja listy dni...`]
      }));

      // Refresh parents list
      if (onRefreshDates) {
        onRefreshDates();
      }

      setTimeout(() => {
        setAutoArchiveStatus(prev => ({ ...prev, active: false }));
      }, 7000);
    };

    runArchive();
  }, [coWyjechaloDates, dispatchWebhookUrl, hasRunAutoArchive, onRefreshDates]);

  // Save Dispatch Webhook URL
  const handleSaveDispatchWebhook = async () => {
    const cleanUrl = dispatchWebhookUrl.trim();
    localStorage.setItem('albatrosova_discord_webhook', cleanUrl);

    try {
      const liveRef = ref(telegramRtdb, 'live_notifications/discord_webhook');
      await dbSet(liveRef, {
        url: cleanUrl,
        updatedAt: new Date().toISOString()
      });
      setDispatchSaveStatus(st('Zapisano Webhook "Co Wyjechało" w bazie Firebase!', 'Saved "Co Wyjechało" Webhook to Firebase!'));
    } catch (err) {
      console.warn('Saved to localStorage, failed Firebase sync:', err);
      setDispatchSaveStatus(st('Zapisano lokalnie w przeglądarce.', 'Saved locally in browser.'));
    }

    setTimeout(() => setDispatchSaveStatus(null), 4000);
  };

  // Test Dispatch Webhook connection
  const handleTestDispatchWebhook = async () => {
    const cleanUrl = dispatchWebhookUrl.trim();
    if (!cleanUrl) {
      setDispatchTestStatus({
        type: 'error',
        message: st('Wprowadź URL Webhooka "Co Wyjechało"!', 'Enter "Co Wyjechało" Webhook URL!')
      });
      return;
    }

    setDispatchTestStatus({ type: 'loading', message: st('Wysyłanie testu...', 'Sending test...') });

    try {
      const res = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: '🔔 **Test Webhooka "Co Wyjechało" z Panelu Admina Albatrosova**',
          embeds: [
            {
              title: '✅ Połączenie aktywne!',
              description: st(
                'Kanał do pobierania zestawień wyjazdów ("Co Wyjechało") działa poprawnie.',
                'The channel for receiving dispatch/departure logs is working correctly.'
              ),
              color: 0x10b981, // Emerald
              timestamp: new Date().toISOString(),
              footer: {
                text: 'System Albatrosova Live • Webhook Co Wyjechało'
              }
            }
          ]
        })
      });

      if (res.ok || res.status === 204) {
        setDispatchTestStatus({
          type: 'success',
          message: st('Wiadomość testowa wysłana na Discord!', 'Test message sent to Discord!')
        });
      } else {
        const text = await res.text().catch(() => '');
        setDispatchTestStatus({
          type: 'error',
          message: `${st('Błąd Discord API', 'Discord API error')}: HTTP ${res.status} ${text}`
        });
      }
    } catch (err: any) {
      setDispatchTestStatus({
        type: 'error',
        message: `${st('Błąd sieci / połączenia', 'Network error')}: ${err.message}`
      });
    }
  };

  // Save Photos Webhook URL
  const handleSavePhotosWebhook = async () => {
    const cleanUrl = photosWebhookUrl.trim();
    localStorage.setItem('albatrosova_discord_photos_webhook', cleanUrl);

    try {
      const photosRef = ref(telegramRtdb, 'live_notifications/discord_photos_webhook');
      await dbSet(photosRef, {
        url: cleanUrl,
        updatedAt: new Date().toISOString()
      });
      setPhotosSaveStatus(st('Zapisano Webhook "Zdjęcia Taboru" w bazie Firebase!', 'Saved "Vehicle Photos" Webhook to Firebase!'));
    } catch (err) {
      console.warn('Saved to localStorage, failed Firebase sync:', err);
      setPhotosSaveStatus(st('Zapisano lokalnie w przeglądarce.', 'Saved locally in browser.'));
    }

    setTimeout(() => setPhotosSaveStatus(null), 4000);
  };

  // Test Photos Webhook connection
  const handleTestPhotosWebhook = async () => {
    const cleanUrl = photosWebhookUrl.trim();
    if (!cleanUrl) {
      setPhotosTestStatus({
        type: 'error',
        message: st('Wprowadź URL Webhooka dla Zdjęć Taboru!', 'Enter Vehicle Photos Webhook URL!')
      });
      return;
    }

    setPhotosTestStatus({ type: 'loading', message: st('Wysyłanie testowej karty zdjęcia...', 'Sending test photo card...') });

    try {
      const res = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: '📸 **Test Webhooka Fotografów & Zdjęć Taboru - Albatrosova Live**',
          embeds: [
            {
              title: '📷 Nowe zdjęcie taboru (Próbka testowa)',
              description: st(
                'Oto test powiadomienia z panelu fotografów. Gdy użytkownik doda zdjęcie taboru, trafi ono bezpośrednio na ten kanał Discord.',
                'Test notification from the Photographers Panel. When a user uploads a vehicle photo, it will appear here.'
              ),
              color: 0x6366f1, // Indigo
              fields: [
                { name: '🚌 Numer boczny', value: '`#1042`', inline: true },
                { name: '📍 Trasa / Linia', value: '`Linia 6 (Jelitkowo -> Łostowice)`', inline: true },
                { name: '👤 Autor', value: 'Fotograf Testowy', inline: true }
              ],
              timestamp: new Date().toISOString(),
              footer: {
                text: 'Panel Fotografów • Albatrosova Live'
              }
            }
          ]
        })
      });

      if (res.ok || res.status === 204) {
        setPhotosTestStatus({
          type: 'success',
          message: st('Próbne powiadomienie ze zdjęciem wysłane na Discord!', 'Test photo notification sent to Discord!')
        });
      } else {
        const text = await res.text().catch(() => '');
        setPhotosTestStatus({
          type: 'error',
          message: `${st('Błąd Discord API', 'Discord API error')}: HTTP ${res.status} ${text}`
        });
      }
    } catch (err: any) {
      setPhotosTestStatus({
        type: 'error',
        message: `${st('Błąd sieci / połączenia', 'Network error')}: ${err.message}`
      });
    }
  };

  // Save Channel 1: Approved Photos Webhook URL
  const handleSaveApprovedPhotosWebhook = async () => {
    const cleanUrl = approvedWebhookUrl.trim();
    localStorage.setItem('albatrosova_discord_photos_approved_webhook', cleanUrl);

    try {
      const approvedRef = ref(telegramRtdb, 'live_notifications/discord_photos_approved_webhook');
      await dbSet(approvedRef, {
        url: cleanUrl,
        updatedAt: new Date().toISOString()
      });
      setApprovedSaveStatus(st('Zapisano Webhook "Kanał #1: Dodane" w bazie Firebase!', 'Saved "Channel #1: Approved" Webhook to Firebase!'));
    } catch (err) {
      console.warn('Saved to localStorage, failed Firebase sync:', err);
      setApprovedSaveStatus(st('Zapisano lokalnie w przeglądarce.', 'Saved locally in browser.'));
    }

    setTimeout(() => setApprovedSaveStatus(null), 4000);
  };

  // Test Channel 1: Approved Photos Webhook connection
  const handleTestApprovedPhotosWebhook = async () => {
    const cleanUrl = approvedWebhookUrl.trim();
    if (!cleanUrl) {
      setApprovedTestStatus({
        type: 'error',
        message: st('Wprowadź URL Webhooka dla Kanału Dodanych!', 'Enter Approved Channel Webhook URL!')
      });
      return;
    }

    setApprovedTestStatus({ type: 'loading', message: st('Wysyłanie testu na Kanał Dodanych...', 'Sending test to Approved Channel...') });

    try {
      const res = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: '🟢 **[TEST KANAŁU 1: DODANE] - Zdjęcia Akceptowane**',
          embeds: [
            {
              title: '✅ Kanał Zdjęć Dodanych Działa Prawidłowo!',
              description: 'Tutaj trafiają wszystkie zdjęcia taboru po kliknięciu guzika **"Dodane"**.',
              color: 65280, // Emerald green
              timestamp: new Date().toISOString(),
              footer: { text: 'Moderacja Albatrosova • Kanał #1: Dodane' }
            }
          ]
        })
      });

      if (res.ok || res.status === 204) {
        setApprovedTestStatus({ type: 'success', message: st('Wysłano wiadomość testową na Kanał #1: DODANE!', 'Test sent to Channel #1: APPROVED!') });
      } else {
        const text = await res.text().catch(() => '');
        setApprovedTestStatus({ type: 'error', message: `HTTP ${res.status} ${text}` });
      }
    } catch (err: any) {
      setApprovedTestStatus({ type: 'error', message: err.message || 'Błąd połączenia' });
    }
  };

  // Save Channel 2: Rejected Photos Webhook URL
  const handleSaveRejectedPhotosWebhook = async () => {
    const cleanUrl = rejectedWebhookUrl.trim();
    localStorage.setItem('albatrosova_discord_photos_rejected_webhook', cleanUrl);

    try {
      const rejectedRef = ref(telegramRtdb, 'live_notifications/discord_photos_rejected_webhook');
      await dbSet(rejectedRef, {
        url: cleanUrl,
        updatedAt: new Date().toISOString()
      });
      setRejectedSaveStatus(st('Zapisano Webhook "Kanał #2: Odrzucone" w bazie Firebase!', 'Saved "Channel #2: Rejected" Webhook to Firebase!'));
    } catch (err) {
      console.warn('Saved to localStorage, failed Firebase sync:', err);
      setRejectedSaveStatus(st('Zapisano lokalnie w przeglądarce.', 'Saved locally in browser.'));
    }

    setTimeout(() => setRejectedSaveStatus(null), 4000);
  };

  // Test Channel 2: Rejected Photos Webhook connection
  const handleTestRejectedPhotosWebhook = async () => {
    const cleanUrl = rejectedWebhookUrl.trim();
    if (!cleanUrl) {
      setRejectedTestStatus({
        type: 'error',
        message: st('Wprowadź URL Webhooka dla Kanału Odrzuconych!', 'Enter Rejected Channel Webhook URL!')
      });
      return;
    }

    setRejectedTestStatus({ type: 'loading', message: st('Wysyłanie testu na Kanał Odrzuconych...', 'Sending test to Rejected Channel...') });

    try {
      const res = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: '🔴 **[TEST KANAŁU 2: ODRZUCONE] - Zdjęcia Odrzucone**',
          embeds: [
            {
              title: '❌ Kanał Zdjęć Odrzuconych Działa Prawidłowo!',
              description: 'Tutaj trafiają wszystkie zdjęcia taboru po kliknięciu guzika **"Odrzucone"**.',
              color: 16711680, // Rose red
              timestamp: new Date().toISOString(),
              footer: { text: 'Moderacja Albatrosova • Kanał #2: Odrzucone' }
            }
          ]
        })
      });

      if (res.ok || res.status === 204) {
        setRejectedTestStatus({ type: 'success', message: st('Wysłano wiadomość testową na Kanał #2: ODRZUCONE!', 'Test sent to Channel #2: REJECTED!') });
      } else {
        const text = await res.text().catch(() => '');
        setRejectedTestStatus({ type: 'error', message: `HTTP ${res.status} ${text}` });
      }
    } catch (err: any) {
      setRejectedTestStatus({ type: 'error', message: err.message || 'Błąd połączenia' });
    }
  };

  // Send "Co Wyjechało" JSON data for selected date to Discord Webhook
  const handleSendCoWyjechaloToDiscord = async () => {
    const cleanUrl = dispatchWebhookUrl.trim();
    if (!cleanUrl) {
      setSendStatus({
        type: 'error',
        message: st('Brak skonfigurowanego URL Webhooka "Co Wyjechało"!', '"Co Wyjechało" Webhook URL is missing!')
      });
      return;
    }

    if (!selectedCoWyjechaloDate) {
      setSendStatus({
        type: 'error',
        message: st('Wybierz dzień z bazy "Co Wyjechało"!', 'Please select a date from "Co Wyjechało"!')
      });
      return;
    }

    if (!cwData || cwData.length === 0) {
      setSendStatus({
        type: 'error',
        message: st('Wybrany dzień nie zawiera danych pojazdów.', 'Selected day has no vehicle data.')
      });
      return;
    }

    setSendStatus({
      type: 'loading',
      message: st(`Wysyłanie danych z dnia ${selectedCoWyjechaloDate} na Discord...`, `Sending ${selectedCoWyjechaloDate} data to Discord...`)
    });

    try {
      const jsonString = JSON.stringify(cwData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const fileName = `co_wyjechalo_${selectedCoWyjechaloDate}.json`;

      // Build stats breakdown
      const tramCount = cwData.filter((v: any) => v.type === 'tram' || v.vehicleType === 'tram').length;
      const busCount = cwData.filter((v: any) => v.type === 'bus' || v.vehicleType === 'bus').length;
      const trainCount = cwData.filter((v: any) => v.type === 'train' || v.vehicleType === 'train').length;

      const payload = {
        content: `📊 **Baza "Co Wyjechało" - Dzień ${selectedCoWyjechaloDate}**`,
        embeds: [
          {
            title: `🚌 Baza Aktywności Pojazdów`,
            description: st(
              `Wyeksportowano pełną bazę danych pojazdów aktywnych na trasach w dniu **${selectedCoWyjechaloDate}**.\n\n` +
              `• **Łącznie pojazdów:** \`${cwData.length}\`\n` +
              `• **Tramwaje:** \`${tramCount}\` | **Autobusy:** \`${busCount}\`${trainCount > 0 ? ` | **Pociągi:** \`${trainCount}\`` : ''}\n` +
              `• **Format załącznika:** \`${fileName}\` (JSON)\n` +
              `• **Źródło bazy:** Firebase RTDB (\`co_wyjechalo/${selectedCoWyjechaloDate}\`)`,
              `Exported vehicle activity database for **${selectedCoWyjechaloDate}**.\n\n` +
              `• **Total vehicles:** \`${cwData.length}\`\n` +
              `• **Format:** \`${fileName}\` (JSON)\n` +
              `• **Database Source:** Firebase RTDB`
            ),
            color: 0x10b981, // Emerald green
            footer: {
              text: 'System Albatrosova Live • Ekscerpcja i Eksport Bazy'
            },
            timestamp: new Date().toISOString()
          }
        ]
      };

      const formData = new FormData();
      formData.append('payload_json', JSON.stringify(payload));
      formData.append('file', blob, fileName);

      const res = await fetch(cleanUrl, {
        method: 'POST',
        body: formData
      });

      if (res.ok || res.status === 204) {
        setSendStatus({
          type: 'success',
          message: st(
            `Pomyślnie wysłano dane JSON z dnia ${selectedCoWyjechaloDate} (${cwData.length} pojazdów) jako załącznik na Discord!`,
            `Successfully sent JSON for ${selectedCoWyjechaloDate} (${cwData.length} vehicles) as attachment to Discord!`
          )
        });
      } else {
        const text = await res.text().catch(() => '');
        setSendStatus({
          type: 'error',
          message: `${st('Błąd Discord API', 'Discord API error')}: HTTP ${res.status} ${text}`
        });
      }
    } catch (err: any) {
      setSendStatus({
        type: 'error',
        message: `${st('Błąd podczas wysyłania', 'Error sending data')}: ${err.message}`
      });
    }
  };

  // Download JSON file locally
  const handleDownloadJson = () => {
    if (!cwData || cwData.length === 0) return;
    const jsonString = JSON.stringify(cwData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `co_wyjechalo_${selectedCoWyjechaloDate || 'export'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Copy JSON to clipboard
  const handleCopyJson = () => {
    if (!cwData || cwData.length === 0) return;
    const jsonString = JSON.stringify(cwData, null, 2);
    navigator.clipboard.writeText(jsonString).then(() => {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2500);
    });
  };

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto animate-fade-in">
      {/* Header Banner */}
      <div className={`${cardBg} p-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border ${isLight ? 'border-slate-200/80 shadow-sm' : 'border-slate-800'}`}>
        <div>
          <h3 className={`text-base font-extrabold flex items-center gap-2 uppercase tracking-wider ${textHeading}`}>
            <Send className="h-5 w-5 text-indigo-500 animate-pulse" />
            {st('Zarządzanie Integracją Discord Webhook', 'Discord Webhook Integration Management')}
          </h3>
          <p className={`text-xs ${textSub} mt-1 max-w-2xl`}>
            {st(
              'Konfiguruj osobne kanały Discord Webhook dla raportów wyjazdów ("Co Wyjechało") oraz zdjęć wozów nadsyłanych przez fotografów.',
              'Configure dedicated Discord Webhook channels for vehicle dispatch logs ("Co Wyjechało") and photographer photo uploads.'
            )}
          </p>
        </div>
        

      </div>

      {/* Navigation Sub-Tabs: "Co Wyjechało" vs "Zdjęcia Taboru" */}
      <div className={`p-1.5 rounded-2xl border flex items-center gap-2 ${isLight ? 'bg-slate-200/60 border-slate-300/60' : 'bg-slate-900/80 border-slate-800'}`}>
        <button
          type="button"
          onClick={() => setActiveSubTab('dispatch')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSubTab === 'dispatch'
              ? (isLight ? 'bg-white text-indigo-900 shadow-md border border-slate-200' : 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30')
              : (isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/50' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50')
          }`}
        >
          <Activity className="h-4 w-4 shrink-0" />
          <span>🚌 {st('1. Webhook "Co Wyjechało" (Baza i Raporty)', '1. "Co Wyjechało" Webhook (Data & Reports)')}</span>
          {dispatchWebhookUrl.trim() && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse ml-1" title="Skonfigurowany" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('photos')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSubTab === 'photos'
              ? (isLight ? 'bg-white text-indigo-900 shadow-md border border-slate-200' : 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30')
              : (isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/50' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50')
          }`}
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>📸 {st('2. Webhook "Zdjęcia Taboru" (Fotografowie)', '2. "Vehicle Photos" Webhook (Photographers)')}</span>
          {photosWebhookUrl.trim() && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse ml-1" title="Skonfigurowany" />
          )}
        </button>
      </div>

      {/* TAB 1: CO WYJECHAŁO & DISPATCH WEBHOOK */}
      {activeSubTab === 'dispatch' && (
        <div className="flex flex-col gap-6 animate-fade-in">
          {autoArchiveStatus.active && (
            <div className={`p-4 rounded-2xl border flex flex-col gap-3 animate-fade-in ${
              isLight ? 'bg-indigo-50 border-indigo-200' : 'bg-indigo-950/30 border-indigo-500/20 shadow-lg shadow-indigo-950/20'
            }`}>
              <div className="flex items-center justify-between gap-3 border-b border-indigo-500/20 pb-2">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-indigo-400 animate-spin" />
                  <span className={`text-xs font-extrabold uppercase tracking-wider ${isLight ? 'text-indigo-900' : 'text-indigo-200'}`}>
                    {st('Automatyczna archiwizacja starszych dni', 'Auto-archiving older days')}
                  </span>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  isLight ? 'bg-indigo-200 text-indigo-800' : 'bg-indigo-500/20 text-indigo-300'
                }`}>
                  {autoArchiveStatus.completedCount} / {autoArchiveStatus.total}
                </span>
              </div>
              
              <div className="flex flex-col gap-1 max-h-32 overflow-y-auto font-mono text-[10px] p-2.5 rounded-lg bg-slate-950/90 text-indigo-300 border border-indigo-500/10">
                {autoArchiveStatus.logs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 leading-relaxed">
                    <span className="text-indigo-500 select-none">&gt;</span>
                    <span>{log}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Dispatch Webhook Settings Card */}
          <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-5 ${isLight ? 'border-slate-200/80 shadow-sm' : 'border-slate-800'}`}>
            <div className="flex items-center justify-between gap-3 border-b pb-3 border-indigo-500/20">
              <h4 className={`text-sm font-extrabold flex items-center gap-2 uppercase tracking-wider ${textHeading}`}>
                <Link2 className="h-4 w-4 text-indigo-500" />
                {st('Ustawienia Webhooka "Co Wyjechało"', '"Co Wyjechało" Webhook URL Settings')}
              </h4>
              <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 ${
                dispatchWebhookUrl.trim()
                  ? (isLight ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-950/80 text-emerald-300')
                  : (isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-950/80 text-amber-300')
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${dispatchWebhookUrl.trim() ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {dispatchWebhookUrl.trim() ? st('Aktywny', 'Active') : st('Brak URL', 'No URL')}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {st('Adres Webhooka Discord dla raportów wyjazdów (https://discord.com/api/webhooks/...)', 'Discord Webhook URL for dispatch records')}
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={dispatchWebhookUrl}
                  onChange={(e) => setDispatchWebhookUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/123456789/abcdef..."
                  className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-mono transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isLight 
                      ? 'bg-slate-100 border border-slate-250 text-slate-900 placeholder:text-slate-400' 
                      : 'bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveDispatchWebhook}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Check className="h-4 w-4" />
                  {st('Zapisz URL', 'Save URL')}
                </button>
                <button
                  type="button"
                  onClick={handleTestDispatchWebhook}
                  disabled={!dispatchWebhookUrl.trim() || dispatchTestStatus?.type === 'loading'}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                    !dispatchWebhookUrl.trim() || dispatchTestStatus?.type === 'loading'
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <Send className="h-4 w-4" />
                  {st('Testuj Webhook', 'Test Webhook')}
                </button>
              </div>

              {dispatchSaveStatus && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 animate-fade-in mt-1">
                  <CheckCircle2 className="h-4 w-4" />
                  {dispatchSaveStatus}
                </div>
              )}

              {dispatchTestStatus && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2.5 animate-fade-in ${
                  dispatchTestStatus.type === 'loading'
                    ? (isLight ? 'bg-sky-50 text-sky-800 border border-sky-200' : 'bg-sky-950/60 text-sky-300 border border-sky-800/50')
                    : dispatchTestStatus.type === 'success'
                    ? (isLight ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50')
                    : (isLight ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-rose-950/60 text-rose-300 border border-rose-800/50')
                }`}>
                  {dispatchTestStatus.type === 'loading' && <RefreshCw className="h-4 w-4 text-sky-400 animate-spin shrink-0 mt-0.5" />}
                  {dispatchTestStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />}
                  {dispatchTestStatus.type === 'error' && <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />}
                  <span>{dispatchTestStatus.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Co Wyjechało Day Selection & Discord JSON Dispatcher */}
          <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-5 ${isLight ? 'border-slate-200/80 shadow-sm' : 'border-slate-800'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-emerald-500/20">
              <h4 className={`text-sm font-extrabold flex items-center gap-2 uppercase tracking-wider ${textHeading}`}>
                <Activity className="h-4 w-4 text-emerald-500" />
                {st('Pobieranie i Wysyłanie Dnia "Co Wyjechało" w Formacie JSON', 'Fetch & Dispatch "Co Wyjechało" JSON Day to Discord')}
              </h4>
            </div>

            {/* Date selection row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="flex flex-col gap-1.5 md:col-span-1">
                <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {st('Wybierz dzień z bazy historii ("Co Wyjechało")', 'Select Date from "Co Wyjechało" Database')}:
                </label>
                <select
                  value={selectedCoWyjechaloDate}
                  onChange={(e) => {
                    onSelectCoWyjechaloDate(e.target.value);
                    setSendStatus(null);
                  }}
                  className={`w-full px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer ${
                    isLight 
                      ? 'bg-slate-100 border border-slate-250 text-slate-900' 
                      : 'bg-slate-950 border border-slate-800 text-slate-100'
                  }`}
                >
                  {coWyjechaloDates.length === 0 ? (
                    <option value="">{st('Ładowanie dostępnych dni...', 'Loading available dates...')}</option>
                  ) : (
                    coWyjechaloDates.map((date) => (
                      <option key={date} value={date}>
                        📅 {date} {date === selectedCoWyjechaloDate ? st('(Wybrany)', '(Selected)') : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex items-center gap-2 md:col-span-2">
                <button
                  type="button"
                  onClick={handleSendCoWyjechaloToDiscord}
                  disabled={!selectedCoWyjechaloDate || cwLoading || sendStatus?.type === 'loading' || cwData.length === 0}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-lg active:scale-98 flex items-center justify-center gap-2 cursor-pointer ${
                    !selectedCoWyjechaloDate || cwLoading || sendStatus?.type === 'loading' || cwData.length === 0
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                  }`}
                >
                  {sendStatus?.type === 'loading' ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {st('Wyślij na Discord (JSON)', 'Send to Discord (JSON)')}
                </button>

                {onDeleteCoWyjechaloDate && (
                  <button
                    type="button"
                    disabled={!selectedCoWyjechaloDate}
                    onClick={() => onDeleteCoWyjechaloDate(selectedCoWyjechaloDate)}
                    className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-lg active:scale-98 flex items-center justify-center gap-2 cursor-pointer ${
                      !selectedCoWyjechaloDate
                        ? 'bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                        : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                    }`}
                  >
                    <Trash2 className="h-4 w-4" />
                    {st('Usuń dzień z Firebase', 'Delete day from Firebase')}
                  </button>
                )}
              </div>
            </div>

            {/* Selected Day Stats & Info Box */}
            {selectedCoWyjechaloDate && (
              <div className={`p-4 rounded-xl border flex flex-col gap-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-slate-700/30">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <FileJson className="h-4 w-4 text-emerald-400" />
                    <span className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                      {st('Dane JSON dla dnia:', 'JSON Data for:')} <strong className="text-emerald-500">{selectedCoWyjechaloDate}</strong>
                    </span>
                  </div>

                  {cwData.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                          copiedJson 
                            ? 'bg-emerald-500 text-white' 
                            : (isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 text-slate-200')
                        }`}
                      >
                        {copiedJson ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedJson ? st('Skopiowano!', 'Copied!') : st('Kopiuj JSON', 'Copy JSON')}
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                          isLight ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-900' : 'bg-indigo-900/60 hover:bg-indigo-800/80 text-indigo-200'
                        }`}
                      >
                        <Download className="h-3 w-3" />
                        {st('Pobierz .JSON', 'Download .JSON')}
                      </button>
                    </div>
                  )}
                </div>

                {cwLoading ? (
                  <div className="py-6 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-500" />
                    <span>{st('Pobieranie rekordu z bazy Firebase RTDB...', 'Fetching record from Firebase RTDB...')}</span>
                  </div>
                ) : cwError ? (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{cwError}</span>
                  </div>
                ) : cwData.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    {st('Brak wpisów pojazdów dla tego dnia w bazie Firebase RTDB.', 'No vehicle records found for this date in Firebase RTDB.')}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">{st('Liczba pojazdów', 'Total Vehicles')}</span>
                        <strong className="text-sm font-black text-emerald-400">{cwData.length}</strong>
                      </div>
                      <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">{st('Tramwaje', 'Trams')}</span>
                        <strong className="text-sm font-black text-red-400">
                          {cwData.filter((v: any) => v.type === 'tram' || v.vehicleType === 'tram').length}
                        </strong>
                      </div>
                      <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">{st('Autobusy', 'Buses')}</span>
                        <strong className="text-sm font-black text-blue-400">
                          {cwData.filter((v: any) => v.type === 'bus' || v.vehicleType === 'bus').length}
                        </strong>
                      </div>
                      <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">{st('Rozmiar JSON', 'JSON Size')}</span>
                        <strong className="text-sm font-black text-indigo-400">
                          {(JSON.stringify(cwData).length / 1024).toFixed(1)} KB
                        </strong>
                      </div>
                    </div>

                    {/* Code preview snippet */}
                    <div className="relative">
                      <pre className={`p-3 rounded-xl text-[11px] font-mono overflow-x-auto max-h-48 border ${
                        isLight ? 'bg-slate-900 text-slate-100 border-slate-800' : 'bg-black/90 text-emerald-300 border-slate-800'
                      }`}>
                        <code>
                          {JSON.stringify(cwData.slice(0, 3), null, 2)}
                          {cwData.length > 3 ? `\n\n... + ${cwData.length - 3} ${st('więcej pojazdów', 'more vehicles')}` : ''}
                        </code>
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Send status feedback message */}
            {sendStatus && (
              <div className={`p-3.5 rounded-xl text-xs font-bold flex items-start gap-2.5 animate-fade-in ${
                sendStatus.type === 'loading'
                  ? (isLight ? 'bg-sky-50 text-sky-800 border border-sky-200' : 'bg-sky-950/60 text-sky-300 border border-sky-800/50')
                  : sendStatus.type === 'success'
                  ? (isLight ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50')
                  : (isLight ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-rose-950/60 text-rose-300 border border-rose-800/50')
              }`}>
                {sendStatus.type === 'loading' && <RefreshCw className="h-4 w-4 text-sky-400 animate-spin shrink-0 mt-0.5" />}
                {sendStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />}
                {sendStatus.type === 'error' && <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />}
                <span>{sendStatus.message}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ZDJĘCIA TABORU / FOTOGRAFOWIE WEBHOOK */}
      {activeSubTab === 'photos' && (
        <div className="flex flex-col gap-6 animate-fade-in">
          <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-5 ${isLight ? 'border-slate-200/80 shadow-sm' : 'border-slate-800'}`}>
            <div className="flex items-center justify-between gap-3 border-b pb-3 border-indigo-500/20">
              <h4 className={`text-sm font-extrabold flex items-center gap-2 uppercase tracking-wider ${textHeading}`}>
                <Camera className="h-4 w-4 text-indigo-500" />
                {st('Ustawienia Webhooka "Zdjęcia Taboru" (Panel Fotografów)', 'Vehicle Photos Webhook URL Settings (Photographers Panel)')}
              </h4>
              <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 ${
                photosWebhookUrl.trim()
                  ? (isLight ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-950/80 text-emerald-300')
                  : (isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-950/80 text-amber-300')
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${photosWebhookUrl.trim() ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {photosWebhookUrl.trim() ? st('Aktywny Dedykowany', 'Dedicated Active') : st('Używa Domyślnego', 'Using Fallback')}
              </span>
            </div>

            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'} leading-relaxed`}>
              {st(
                'Ten adres Webhook odbiera zdjęcia taboru dodawane przez użytkowników w panelu "Fotografowie". Gdy wkleisz tu dedykowany URL Webhooka, wszystkie fotki wozów i opisy trafią bezpośrednio na podany kanał ze zdjęciami na Discordzie.',
                'This Webhook URL receives vehicle photos submitted by users in the Photographers panel. When configured, photo uploads and captions will be automatically formatted and sent to this Discord channel.'
              )}
            </p>

            <div className="flex flex-col gap-3">
              <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {st('Adres Webhooka Discord dla Zdjęć (https://discord.com/api/webhooks/...)', 'Discord Webhook URL for Vehicle Photos')}
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={photosWebhookUrl}
                  onChange={(e) => setPhotosWebhookUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/123456789/abcdef..."
                  className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-mono transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isLight 
                      ? 'bg-slate-100 border border-slate-250 text-slate-900 placeholder:text-slate-400' 
                      : 'bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSavePhotosWebhook}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Check className="h-4 w-4" />
                  {st('Zapisz URL', 'Save URL')}
                </button>
                <button
                  type="button"
                  onClick={handleTestPhotosWebhook}
                  disabled={!photosWebhookUrl.trim() || photosTestStatus?.type === 'loading'}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                    !photosWebhookUrl.trim() || photosTestStatus?.type === 'loading'
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <Send className="h-4 w-4" />
                  {st('Testuj Webhook Zdjęć', 'Test Photos Webhook')}
                </button>
              </div>

              {photosSaveStatus && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 animate-fade-in mt-1">
                  <CheckCircle2 className="h-4 w-4" />
                  {photosSaveStatus}
                </div>
              )}

              {photosTestStatus && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2.5 animate-fade-in ${
                  photosTestStatus.type === 'loading'
                    ? (isLight ? 'bg-sky-50 text-sky-800 border border-sky-200' : 'bg-sky-950/60 text-sky-300 border border-sky-800/50')
                    : photosTestStatus.type === 'success'
                    ? (isLight ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50')
                    : (isLight ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-rose-950/60 text-rose-300 border border-rose-800/50')
                }`}>
                  {photosTestStatus.type === 'loading' && <RefreshCw className="h-4 w-4 text-sky-400 animate-spin shrink-0 mt-0.5" />}
                  {photosTestStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />}
                  {photosTestStatus.type === 'error' && <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />}
                  <span>{photosTestStatus.message}</span>
                </div>
              )}
            </div>

            {/* CHANNEL 1: ZDJĘCIA DODANE (APPROVED) WEBHOOK */}
            <div className="flex flex-col gap-3 pt-4 border-t border-indigo-500/20">
              <div className="flex items-center justify-between gap-2">
                <label className={`text-xs font-black flex items-center gap-1.5 ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>{st('Kanał #1: Zdjęcia Dodane (Zaakceptowane)', 'Channel #1: Approved Photos')}</span>
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Guzik "Dodane"
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'} leading-relaxed`}>
                {st('URL Webhooka dla kanału Discord, na który bot przesyła zdjęcie po kliknięciu guzika "Dodane".', 'Webhook URL for Discord channel receiving photos after clicking "Dodane" button.')}
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={approvedWebhookUrl}
                  onChange={(e) => setApprovedWebhookUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/..."
                  className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-mono transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                    isLight 
                      ? 'bg-slate-100 border border-slate-250 text-slate-900 placeholder:text-slate-400' 
                      : 'bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveApprovedPhotosWebhook}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Check className="h-4 w-4" />
                  {st('Zapisz Kanał 1', 'Save Channel 1')}
                </button>
                <button
                  type="button"
                  onClick={handleTestApprovedPhotosWebhook}
                  disabled={!approvedWebhookUrl.trim() || approvedTestStatus?.type === 'loading'}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                    !approvedWebhookUrl.trim() || approvedTestStatus?.type === 'loading'
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                      : 'bg-emerald-700 hover:bg-emerald-600 text-white'
                  }`}
                >
                  <Send className="h-4 w-4" />
                  {st('Testuj Kanał 1', 'Test Channel 1')}
                </button>
              </div>

              {approvedSaveStatus && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 animate-fade-in mt-1">
                  <CheckCircle2 className="h-4 w-4" />
                  {approvedSaveStatus}
                </div>
              )}

              {approvedTestStatus && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2.5 animate-fade-in ${
                  approvedTestStatus.type === 'loading' ? 'bg-sky-950/60 text-sky-300 border border-sky-800/50' : approvedTestStatus.type === 'success' ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50' : 'bg-rose-950/60 text-rose-300 border border-rose-800/50'
                }`}>
                  {approvedTestStatus.type === 'loading' && <RefreshCw className="h-4 w-4 text-sky-400 animate-spin shrink-0 mt-0.5" />}
                  {approvedTestStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />}
                  {approvedTestStatus.type === 'error' && <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />}
                  <span>{approvedTestStatus.message}</span>
                </div>
              )}
            </div>

            {/* CHANNEL 2: ZDJĘCIA ODRZUCONE (REJECTED) WEBHOOK */}
            <div className="flex flex-col gap-3 pt-4 border-t border-indigo-500/20">
              <div className="flex items-center justify-between gap-2">
                <label className={`text-xs font-black flex items-center gap-1.5 ${isLight ? 'text-rose-800' : 'text-rose-400'}`}>
                  <XCircle className="h-4 w-4 text-rose-500" />
                  <span>{st('Kanał #2: Zdjęcia Odrzucone', 'Channel #2: Rejected Photos')}</span>
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  Guzik "Odrzucone"
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'} leading-relaxed`}>
                {st('URL Webhooka dla kanału Discord, na który bot przesyła zdjęcie po kliknięciu guzika "Odrzucone".', 'Webhook URL for Discord channel receiving photos after clicking "Odrzucone" button.')}
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={rejectedWebhookUrl}
                  onChange={(e) => setRejectedWebhookUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/..."
                  className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-mono transition-all focus:outline-none focus:ring-2 focus:ring-rose-500/50 ${
                    isLight 
                      ? 'bg-slate-100 border border-slate-250 text-slate-900 placeholder:text-slate-400' 
                      : 'bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveRejectedPhotosWebhook}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Check className="h-4 w-4" />
                  {st('Zapisz Kanał 2', 'Save Channel 2')}
                </button>
                <button
                  type="button"
                  onClick={handleTestRejectedPhotosWebhook}
                  disabled={!rejectedWebhookUrl.trim() || rejectedTestStatus?.type === 'loading'}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                    !rejectedWebhookUrl.trim() || rejectedTestStatus?.type === 'loading'
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                      : 'bg-rose-700 hover:bg-rose-600 text-white'
                  }`}
                >
                  <Send className="h-4 w-4" />
                  {st('Testuj Kanał 2', 'Test Channel 2')}
                </button>
              </div>

              {rejectedSaveStatus && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 animate-fade-in mt-1">
                  <CheckCircle2 className="h-4 w-4" />
                  {rejectedSaveStatus}
                </div>
              )}

              {rejectedTestStatus && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2.5 animate-fade-in ${
                  rejectedTestStatus.type === 'loading' ? 'bg-sky-950/60 text-sky-300 border border-sky-800/50' : rejectedTestStatus.type === 'success' ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50' : 'bg-rose-950/60 text-rose-300 border border-rose-800/50'
                }`}>
                  {rejectedTestStatus.type === 'loading' && <RefreshCw className="h-4 w-4 text-sky-400 animate-spin shrink-0 mt-0.5" />}
                  {rejectedTestStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />}
                  {rejectedTestStatus.type === 'error' && <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />}
                  <span>{rejectedTestStatus.message}</span>
                </div>
              )}
            </div>

            {/* Info Box about Photographers Integration */}
            <div className={`mt-2 p-4 rounded-xl border flex flex-col gap-2 ${
              isLight ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950' : 'bg-indigo-950/40 border-indigo-900/50 text-indigo-200'
            }`}>
              <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-indigo-500">
                <Sparkles className="h-4 w-4" />
                {st('Jak działa automatyczna wysyłka zdjęć?', 'How automated photo uploads work')}
              </div>
              <p className="text-xs leading-relaxed opacity-90">
                {st(
                  '1. Użytkownik otwiera modal "Fotografowie" na żywym widoku wozu.\n' +
                  '2. Wybiera plik graficzny (JPG/PNG), podaje opcjonalny podpis oraz numer boczny.\n' +
                  '3. System automatycznie przesyła plik ze zdjęciem i sformatowanym osadzeniem (embed) do tego Webhooka Discord.\n' +
                  '4. Jeśli ten dedykowany URL nie jest ustawiony, system użyje domyślnego webhooka głównego.',
                  '1. User opens the Photographers modal from vehicle details.\n' +
                  '2. Selects an image file (JPG/PNG), enters optional caption and side number.\n' +
                  '3. System automatically posts the photo file with embed card to this Discord Webhook.\n' +
                  '4. If no dedicated photo webhook is set, it gracefully falls back to the main webhook.'
                )}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
