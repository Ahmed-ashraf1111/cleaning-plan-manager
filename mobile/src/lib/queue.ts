import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { api, ApiError } from "./api";

export type ChecklistItem = { label: string; checked: boolean };

export type PendingScan = {
  scanId: string;
  qrToken: string;
  scannedAt: string;
  checklist: ChecklistItem[];
  photoUri?: string;
};

type SyncResponse = {
  results: { scanId: string; status: "created" | "duplicate" | "rejected"; message?: string }[];
};

const KEY = "pending_scans";
let syncing = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeQueue(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export async function getPending(): Promise<PendingScan[]> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : [];
}

async function savePending(list: PendingScan[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
  notify();
}

export async function enqueueScan(
  qrToken: string,
  checklist: ChecklistItem[],
  photoUri?: string
): Promise<PendingScan> {
  const scan: PendingScan = {
    scanId: Crypto.randomUUID(),
    qrToken,
    scannedAt: new Date().toISOString(),
    checklist,
    photoUri,
  };
  const list = await getPending();
  await savePending([...list, scan]);
  return scan;
}

async function uploadPhoto(scanId: string, uri: string) {
  // File from expo-file-system implements Blob, so FormData accepts it
  const form = new FormData();
  form.append("photo", new File(uri), `${scanId}.jpg`);
  await api(`/scans/${scanId}/photo`, { method: "POST", body: form });
}

// Sends every pending scan. The scanId makes retries safe (no duplicates).
export async function syncPending(): Promise<number> {
  if (syncing) return 0;
  syncing = true;
  try {
    const list = await getPending();
    if (list.length === 0) return 0;

    const { results } = await api<SyncResponse>("/scans/sync", {
      method: "POST",
      body: JSON.stringify({
        scans: list.map(({ scanId, qrToken, scannedAt, checklist }) => ({
          scanId,
          qrToken,
          scannedAt,
          checklist,
        })),
      }),
    });

    const done = new Set(results.map((r) => r.scanId));
    for (const scan of list) {
      const result = results.find((r) => r.scanId === scan.scanId);
      if (result && result.status !== "rejected" && scan.photoUri) {
        try {
          await uploadPhoto(scan.scanId, scan.photoUri);
        } catch {
          // Photo failed, the scan itself is already stored
        }
      }
    }

    const remaining = (await getPending()).filter((s) => !done.has(s.scanId));
    await savePending(remaining);
    return done.size;
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) return 0;
    throw e;
  } finally {
    syncing = false;
  }
}

// Syncs on app start, whenever the connection comes back,
// and retries every few seconds while scans are still waiting
export function startAutoSync() {
  syncPending().catch(() => {});

  const unsubscribe = NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      syncPending().catch(() => {});
    }
  });

  const timer = setInterval(() => {
    getPending()
      .then((list) => {
        if (list.length > 0) return syncPending();
      })
      .catch(() => {});
  }, 3000);

  return () => {
    unsubscribe();
    clearInterval(timer);
  };
}