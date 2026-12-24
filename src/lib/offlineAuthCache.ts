/**
 * Offline-Capable Local Auth PIN & Session Cache (IndexedDB)
 *
 * Security Guarantees:
 * - Strictly local/internal authentication helper.
 * - NEVER stores raw passwords or Google OAuth tokens.
 * - Stores only a salted SHA-256 hash of the user's optional 4–8 digit unlock PIN
 *   alongside a minimal display summary + pending offline sync queue count.
 */

const DB_NAME = 'minmax_offline_auth_v1';
const DB_VERSION = 1;
const STORE_SESSION = 'pin_sessions';
const STORE_SYNC_QUEUE = 'offline_sync_queue';

export interface OfflinePinSessionRecord {
  key: 'active';
  email: string;
  displayName: string;
  role: string;
  pinSaltHex: string;
  pinHashHex: string;
  updatedAtIso: string;
}

export interface OfflineSyncQueueItem {
  id: string;
  kind: 'request' | 'note' | 'template' | 'milestone';
  label: string;
  createdAtIso: string;
  status: 'queued' | 'synced';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSION)) {
        db.createObjectStore(STORE_SESSION, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPinWithSalt(pin: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${saltHex}::${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function saveOfflinePinSession(input: {
  email: string;
  displayName: string;
  role: string;
  pin: string;
}): Promise<void> {
  const cleanPin = String(input.pin || '').trim();
  if (!/^\d{4,8}$/.test(cleanPin)) {
    throw new Error('Offline PIN must be 4 to 8 digits.');
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const pinSaltHex = bytesToHex(saltBytes);
  const pinHashHex = await hashPinWithSalt(cleanPin, pinSaltHex);
  const record: OfflinePinSessionRecord = {
    key: 'active',
    email: String(input.email || '').trim().toLowerCase(),
    displayName: String(input.displayName || 'MinMax Member').trim(),
    role: String(input.role || 'STAFF'),
    pinSaltHex,
    pinHashHex,
    updatedAtIso: new Date().toISOString(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SESSION, 'readwrite');
    tx.objectStore(STORE_SESSION).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to save offline PIN cache.'));
  });
  db.close();
}

export async function getOfflinePinSessionMeta(): Promise<{
  email: string;
  displayName: string;
  role: string;
  updatedAtIso: string;
} | null> {
  try {
    const db = await openDb();
    const record = await new Promise<OfflinePinSessionRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSION, 'readonly');
      const req = tx.objectStore(STORE_SESSION).get('active');
      req.onsuccess = () => resolve(req.result as OfflinePinSessionRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!record) return null;
    return {
      email: record.email,
      displayName: record.displayName,
      role: record.role,
      updatedAtIso: record.updatedAtIso,
    };
  } catch {
    return null;
  }
}

export async function verifyOfflinePin(pin: string): Promise<{
  valid: boolean;
  email?: string;
  displayName?: string;
}> {
  try {
    const db = await openDb();
    const record = await new Promise<OfflinePinSessionRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSION, 'readonly');
      const req = tx.objectStore(STORE_SESSION).get('active');
      req.onsuccess = () => resolve(req.result as OfflinePinSessionRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!record) return { valid: false };
    const candidate = await hashPinWithSalt(String(pin || '').trim(), record.pinSaltHex);
    if (candidate !== record.pinHashHex) return { valid: false };
    return { valid: true, email: record.email, displayName: record.displayName };
  } catch {
    return { valid: false };
  }
}

export async function clearOfflinePinSession(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSION, 'readwrite');
      tx.objectStore(STORE_SESSION).delete('active');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

export async function listOfflineSyncQueue(): Promise<OfflineSyncQueueItem[]> {
  try {
    const db = await openDb();
    const items = await new Promise<OfflineSyncQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SYNC_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_SYNC_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineSyncQueueItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch {
    return [];
  }
}

export async function enqueueOfflineSyncItem(
  item: Omit<OfflineSyncQueueItem, 'id' | 'createdAtIso' | 'status'>
): Promise<OfflineSyncQueueItem> {
  const full: OfflineSyncQueueItem = {
    id: `osq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: item.kind,
    label: item.label.slice(0, 140),
    createdAtIso: new Date().toISOString(),
    status: 'queued',
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SYNC_QUEUE, 'readwrite');
    tx.objectStore(STORE_SYNC_QUEUE).put(full);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return full;
}

export async function markOfflineQueueAllSynced(): Promise<void> {
  try {
    const db = await openDb();
    const items = await listOfflineSyncQueue();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SYNC_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SYNC_QUEUE);
      for (const item of items) {
        if (item.status === 'queued') {
          store.put({ ...item, status: 'synced' });
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
