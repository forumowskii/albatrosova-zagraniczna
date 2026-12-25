import { initializeApp, getApps, getApp } from "firebase/app";
import { getDatabase, ref, get, set as dbSet, remove as dbRemove } from "firebase/database";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBS-DNCbhyeMcmSg4JM7jZkRqWRysHZAx8",
  authDomain: "albatrosova6.firebaseapp.com",
  databaseURL: "https://albatrosova6-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "albatrosova6",
  storageBucket: "albatrosova6.firebasestorage.app",
  messagingSenderId: "1042344167263",
  appId: "1:1042344167263:web:e73e8b50b39420274a58ea",
  measurementId: "G-NYT9L31SQ6"
};

const customFirebaseConfig = {
  apiKey: "AIzaSyBQevEolihT7NZijvm9hTyK577UKinrZtY",
  authDomain: "albatrosova-transrem.firebaseapp.com",
  databaseURL: "https://albatrosova-transrem-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "albatrosova-transrem",
  storageBucket: "albatrosova-transrem.firebasestorage.app",
  messagingSenderId: "94650119894",
  appId: "1:94650119894:web:71902d6f4067777aa8bb77"
};

const telegramFirebaseConfig = {
  apiKey: "AIzaSyASHxTuXkH81TEEIbtmr30PNAEgbWDZy6Q",
  authDomain: "telegramapalbatrosova.firebaseapp.com",
  databaseURL: "https://telegramapalbatrosova-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "telegramapalbatrosova",
  storageBucket: "telegramapalbatrosova.firebasestorage.app",
  messagingSenderId: "898440519302",
  appId: "1:898440519302:web:e283bd815585f0d09cbb07"
};

const app = getApps().find(a => a.name === "[DEFAULT]") || getApps()[0] || initializeApp(firebaseConfig);
const customApp = getApps().find(a => a.name === "custom") || initializeApp(customFirebaseConfig, "custom");
const telegramApp = getApps().find(a => a.name === "telegram") || initializeApp(telegramFirebaseConfig, "telegram");

export const rtdb = getDatabase(app);
export const db = getFirestore(app);

export const customRtdb = getDatabase(customApp);
export const customDb = getFirestore(customApp);

export const telegramRtdb = getDatabase(telegramApp);
export const telegramDb = getFirestore(telegramApp);


// Automatic cleanup helper: ensure required nodes are in Custom RTDB and removed from old RTDB, and clean up extra nodes in Custom RTDB
export async function cleanupOldDummyData() {
  try {
    const targetNodes = [
      'customStops',
      'customRoutes',
      'dummy_brigade_controls',
      'dummy_vehicle_info',
      'social_links',
      'vehicle_configs',
      'system_metadata'
    ];

    // 1. Ensure target nodes are copied to customRtdb, then removed from old rtdb
    for (const node of targetNodes) {
      try {
        const oldSnap = await get(ref(rtdb, node));
        if (oldSnap.exists() && oldSnap.val()) {
          const data = oldSnap.val();
          const customSnap = await get(ref(customRtdb, node));
          if (!customSnap.exists() || !customSnap.val()) {
            console.log(`[Custom Cleanup] Saving ${node} to Custom RTDB...`);
            await dbSet(ref(customRtdb, node), data);
          }
          console.log(`[Custom Cleanup] Removing ${node} from OLD Firebase Realtime Database...`);
          await dbRemove(ref(rtdb, node));
        }
      } catch (nodeErr: any) {
        const msg = String(nodeErr?.message || nodeErr || '');
        if (!msg.toLowerCase().includes('permission') && !msg.toLowerCase().includes('denied')) {
          console.debug(`[Custom Cleanup] Note for ${node}:`, nodeErr);
        }
      }
    }

    // Explicitly delete cached tourist positions from RTDB if present
    try {
      await dbRemove(ref(rtdb, 'tourist_positions_cache'));
      await dbRemove(ref(customRtdb, 'tourist_positions_cache'));
    } catch (e) {
      // ignore
    }

    // 2. Remove accidental nodes from customRtdb to clean up the new DB
    const accidentalNodesInCustom = [
      'vehicle_info_emojis',
      'vehicle_photos',
      'main_button_config',
      'historic_vehicles',
      'historic_button_ranges',
      'historic_button_constants',
      'map_presets',
      'stop_arrows',
      'settings',
      'changelogs',
      'regions'
    ];

    for (const node of accidentalNodesInCustom) {
      try {
        const snap = await get(ref(customRtdb, node));
        if (snap.exists() && snap.val()) {
          const data = snap.val();
          const oldSnap = await get(ref(rtdb, node));
          if (!oldSnap.exists() || !oldSnap.val()) {
            console.log(`[Custom Cleanup] Restoring '${node}' back to OLD Firebase Realtime Database...`);
            await dbSet(ref(rtdb, node), data);
          }
          console.log(`[Custom Cleanup] Deleting accidental node '${node}' from Custom RTDB...`);
          await dbRemove(ref(customRtdb, node));
        }
      } catch (nodeErr: any) {
        const msg = String(nodeErr?.message || nodeErr || '');
        if (!msg.toLowerCase().includes('permission') && !msg.toLowerCase().includes('denied')) {
          console.debug(`[Custom Cleanup] Note for ${node}:`, nodeErr);
        }
      }
    }
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (!msg.toLowerCase().includes('permission') && !msg.toLowerCase().includes('denied')) {
      console.warn("[Custom Cleanup] Notice during cleanup:", err);
    }
  }
}

// Execute cleanup
cleanupOldDummyData();

export default app;
