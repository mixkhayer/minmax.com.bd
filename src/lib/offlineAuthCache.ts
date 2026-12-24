import {
  OFFLINE_MAX_FAILED_ATTEMPTS,
  OFFLINE_MAX_VALIDITY_MS,
  OFFLINE_PBKDF2_ITERATIONS,
  computeOfflineExpiryIso,
  createClientEventId,
  evaluateFailedPinAttempt,
  isOfflineSessionExpired,
  isValidOfflinePin,
  type OfflineMutationStatus,
  type OfflineRbacProfile,
} from '../core/offlineAuth';

const DB_NAME = 'minmax_offline_auth_v1';
const DB_VERSION = 2;
const STORE_PIN = 'pin_sessions';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_MUTATIONS = 'mutation_queue';
const LEGACY_STORE_QUEUE = 'offline_sync_queue';

export interface CachedPinSessionRecord {
  email: string;
  userId: string;
  name: string;
  role: string;
  department: string;
  permissions: string[];
  saltHex: string;
  hashHex: string;
  iterations: number;
  failedAttempts: number;
  createdAtIso: string;
  expiresAtIso: string;
  lastOnlineAtIso: string;
  passkeyCredentialId?: string;
}

export interface OfflineVaultMeta {
  email: string;
  userId: string;
  name: string;
  role: string;
  department: string;
  permissions: string[];
  failedAttempts: number;
  attemptsRemaining: number;
  expiresAtIso: string;
  lastOnlineAtIso: string;
  hasPasskey: boolean;
}

export interface OfflineSnapshotRecord<T = unknown> {
  userId: string;
  savedAtIso: string;
  payload: T;
}

export interface OfflineMutationItem {
  client_event_id: string;
  kind: 'request' | 'note' | 'mail_draft' | 'template';
  label: string;
  endpoint: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
  syncedAtIso?: string;
  status: OfflineMutationStatus;
  errorMessage?: string;
}

export type OfflineUnlockResult =
  | {
      valid: true;
      lockedOut: false;
      expired: false;
      attemptsRemaining: number;
      profile: OfflineRbacProfile;
    }
  | {
      valid: false;
      lockedOut: boolean;
      expired: boolean;
      attemptsRemaining: number;
      reason: string;
    };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomSaltHex(byteLength: number = 16): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

async function derivePinPbkdf2Hex(
  pin: string,
  saltHex: string,
  iterations: number = OFFLINE_PBKDF2_ITERATIONS,
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PIN)) {
        db.createObjectStore(STORE_PIN, { keyPath: 'email' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'userId' });
      }
      if (!db.objectStoreNames.contains(STORE_MUTATIONS)) {
        db.createObjectStore(STORE_MUTATIONS, { keyPath: 'client_event_id' });
      }
      if (!db.objectStoreNames.contains(LEGACY_STORE_QUEUE)) {
        db.createObjectStore(LEGACY_STORE_QUEUE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function toMeta(rec: CachedPinSessionRecord): OfflineVaultMeta {
  return {
    email: rec.email,
    userId: rec.userId,
    name: rec.name,
    role: rec.role,
    department: rec.department,
    permissions: Array.isArray(rec.permissions) ? rec.permissions : [],
    failedAttempts: rec.failedAttempts || 0,
    attemptsRemaining: Math.max(0, OFFLINE_MAX_FAILED_ATTEMPTS - (rec.failedAttempts || 0)),
    expiresAtIso: rec.expiresAtIso,
    lastOnlineAtIso: rec.lastOnlineAtIso,
    hasPasskey: Boolean(rec.passkeyCredentialId),
  };
}

export async function clearOfflineVault(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const storeNames = [STORE_PIN, STORE_SNAPSHOTS, STORE_MUTATIONS, LEGACY_STORE_QUEUE].filter((s) =>
      db.objectStoreNames.contains(s),
    );
    if (storeNames.length === 0) {
      resolve();
      return;
    }
    const tx = db.transaction(storeNames, 'readwrite');
    for (const s of storeNames) {
      tx.objectStore(s).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function saveOfflinePinVault(params: {
  profile: OfflineRbacProfile;
  pin: string;
  passkeyCredentialId?: string;
}): Promise<OfflineVaultMeta | null> {
  if (!isValidOfflinePin(params.pin)) {
    throw new Error('Offline PIN must be 4 to 6 digits.');
  }
  const db = await openDb();
  if (!db) return null;

  const saltHex = randomSaltHex(16);
  const hashHex = await derivePinPbkdf2Hex(params.pin, saltHex, OFFLINE_PBKDF2_ITERATIONS);
  const nowIso = new Date().toISOString();
  const record: CachedPinSessionRecord = {
    email: normalizeEmail(params.profile.email),
    userId: params.profile.userId,
    name: params.profile.name,
    role: params.profile.role,
    department: params.profile.department,
    permissions: Array.isArray(params.profile.permissions) ? params.profile.permissions : [],
    saltHex,
    hashHex,
    iterations: OFFLINE_PBKDF2_ITERATIONS,
    failedAttempts: 0,
    createdAtIso: nowIso,
    expiresAtIso: computeOfflineExpiryIso(Date.now(), OFFLINE_MAX_VALIDITY_MS),
    lastOnlineAtIso: nowIso,
    passkeyCredentialId: params.passkeyCredentialId,
  };

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PIN, 'readwrite');
    // Keep only the active user's offline PIN verifier on this device
    const store = tx.objectStore(STORE_PIN);
    store.clear();
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });

  return toMeta(record);
}

export async function refreshOfflineSessionTimestamp(email: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const key = normalizeEmail(email);
  const rec = await getRawPinRecord(db, key);
  if (!rec) return;
  const updated: CachedPinSessionRecord = {
    ...rec,
    failedAttempts: 0,
    lastOnlineAtIso: new Date().toISOString(),
    expiresAtIso: computeOfflineExpiryIso(Date.now(), OFFLINE_MAX_VALIDITY_MS),
  };
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PIN, 'readwrite');
    tx.objectStore(STORE_PIN).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

function getRawPinRecord(db: IDBDatabase, emailKey?: string): Promise<CachedPinSessionRecord | null> {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_PIN, 'readonly');
    const store = tx.objectStore(STORE_PIN);
    const req = emailKey ? store.get(emailKey) : store.getAll();
    req.onsuccess = () => {
      if (emailKey) {
        resolve((req.result as CachedPinSessionRecord | undefined) || null);
      } else {
        const list = (req.result as CachedPinSessionRecord[]) || [];
        resolve(list.length > 0 ? list[0] : null);
      }
    };
    req.onerror = () => resolve(null);
  });
}

export async function getOfflinePinVaultMeta(email?: string): Promise<OfflineVaultMeta | null> {
  const db = await openDb();
  if (!db) return null;
  const rec = await getRawPinRecord(db, email ? normalizeEmail(email) : undefined);
  if (!rec) return null;

  // Older v1 records lack iterations or expiresAtIso — wipe safely and ask for fresh PIN setup
  if (!rec.iterations || !rec.expiresAtIso) {
    await clearOfflineVault();
    return null;
  }

  if (isOfflineSessionExpired(rec.expiresAtIso) || (rec.failedAttempts || 0) >= OFFLINE_MAX_FAILED_ATTEMPTS) {
    await clearOfflineVault();
    return null;
  }
  return toMeta(rec);
}

export async function verifyOfflinePinWithLockout(email: string, pin: string): Promise<OfflineUnlockResult> {
  const db = await openDb();
  if (!db) {
    return {
      valid: false,
      lockedOut: false,
      expired: false,
      attemptsRemaining: 0,
      reason: 'Offline vault storage is unavailable in this browser.',
    };
  }
  const key = normalizeEmail(email);
  const rec = (await getRawPinRecord(db, key)) || (await getRawPinRecord(db));
  if (!rec || !rec.iterations || !rec.expiresAtIso) {
    return {
      valid: false,
      lockedOut: false,
      expired: true,
      attemptsRemaining: 0,
      reason: 'No active offline PIN vault found. Sign in online with your email and password.',
    };
  }

  if (isOfflineSessionExpired(rec.expiresAtIso)) {
    await clearOfflineVault();
    return {
      valid: false,
      lockedOut: false,
      expired: true,
      attemptsRemaining: 0,
      reason: 'Offline validity expired after 7 days. Cached data was cleared — sign in online.',
    };
  }

  if ((rec.failedAttempts || 0) >= OFFLINE_MAX_FAILED_ATTEMPTS) {
    await clearOfflineVault();
    return {
      valid: false,
      lockedOut: true,
      expired: false,
      attemptsRemaining: 0,
      reason: 'Offline vault locked after 5 failed attempts. Sign in online to reset.',
    };
  }

  if (!isValidOfflinePin(pin)) {
    return {
      valid: false,
      lockedOut: false,
      expired: false,
      attemptsRemaining: Math.max(0, OFFLINE_MAX_FAILED_ATTEMPTS - (rec.failedAttempts || 0)),
      reason: 'Enter your 4 to 6 digit Offline PIN.',
    };
  }

  const candidateHex = await derivePinPbkdf2Hex(pin, rec.saltHex, rec.iterations);
  if (timingSafeEqualHex(candidateHex, rec.hashHex)) {
    const resetRec: CachedPinSessionRecord = {
      ...rec,
      failedAttempts: 0,
    };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PIN, 'readwrite');
      tx.objectStore(STORE_PIN).put(resetRec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return {
      valid: true,
      lockedOut: false,
      expired: false,
      attemptsRemaining: OFFLINE_MAX_FAILED_ATTEMPTS,
      profile: {
        userId: rec.userId,
        name: rec.name,
        email: rec.email,
        role: rec.role,
        department: rec.department,
        permissions: Array.isArray(rec.permissions) ? rec.permissions : [],
      },
    };
  }

  const next = evaluateFailedPinAttempt(rec.failedAttempts || 0, OFFLINE_MAX_FAILED_ATTEMPTS);
  if (next.lockedOut) {
    await clearOfflineVault();
    return {
      valid: false,
      lockedOut: true,
      expired: false,
      attemptsRemaining: 0,
      reason: 'Offline vault locked and cleared after 5 failed PIN attempts. Sign in online.',
    };
  }

  const updatedRec: CachedPinSessionRecord = {
    ...rec,
    failedAttempts: next.failedAttempts,
  };
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PIN, 'readwrite');
    tx.objectStore(STORE_PIN).put(updatedRec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });

  return {
    valid: false,
    lockedOut: false,
    expired: false,
    attemptsRemaining: next.attemptsRemaining,
    reason: `Incorrect PIN. ${next.attemptsRemaining} attempt${next.attemptsRemaining === 1 ? '' : 's'} remaining before lockout.`,
  };
}

export async function isPasskeySupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerOptionalOfflinePasskey(profile: OfflineRbacProfile): Promise<string | null> {
  if (typeof window === 'undefined' || !navigator.credentials || !window.PublicKeyCredential) {
    return null;
  }
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userIdBytes = new TextEncoder().encode(profile.userId);
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'MinMax Family Workspace',
        },
        user: {
          id: userIdBytes,
          name: profile.email,
          displayName: profile.name,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 45_000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) return null;
    return bytesToHex(new Uint8Array(credential.rawId));
  } catch {
    return null;
  }
}

export async function unlockOfflineWithPasskey(): Promise<OfflineUnlockResult> {
  const db = await openDb();
  if (!db) {
    return {
      valid: false,
      lockedOut: false,
      expired: false,
      attemptsRemaining: 0,
      reason: 'Offline vault unavailable.',
    };
  }
  const rec = await getRawPinRecord(db);
  if (!rec || !rec.passkeyCredentialId) {
    return {
      valid: false,
      lockedOut: false,
      expired: false,
      attemptsRemaining: 0,
      reason: 'No passkey enrolled on this device. Use your Offline PIN.',
    };
  }
  if (isOfflineSessionExpired(rec.expiresAtIso)) {
    await clearOfflineVault();
    return {
      valid: false,
      lockedOut: false,
      expired: true,
      attemptsRemaining: 0,
      reason: 'Offline validity expired after 7 days. Sign in online.',
    };
  }
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: hexToBytes(rec.passkeyCredentialId),
          },
        ],
        userVerification: 'required',
        timeout: 45_000,
      },
    });
    if (!assertion) {
      return {
        valid: false,
        lockedOut: false,
        expired: false,
        attemptsRemaining: Math.max(0, OFFLINE_MAX_FAILED_ATTEMPTS - (rec.failedAttempts || 0)),
        reason: 'Passkey verification cancelled.',
      };
    }
    return {
      valid: true,
      lockedOut: false,
      expired: false,
      attemptsRemaining: OFFLINE_MAX_FAILED_ATTEMPTS,
      profile: {
        userId: rec.userId,
        name: rec.name,
        email: rec.email,
        role: rec.role,
        department: rec.department,
        permissions: Array.isArray(rec.permissions) ? rec.permissions : [],
      },
    };
  } catch {
    return {
      valid: false,
      lockedOut: false,
      expired: false,
      attemptsRemaining: Math.max(0, OFFLINE_MAX_FAILED_ATTEMPTS - (rec.failedAttempts || 0)),
      reason: 'Passkey verification failed. Use your 4–6 digit Offline PIN.',
    };
  }
}

export async function saveOfflineSnapshot<T>(userId: string, payload: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const record: OfflineSnapshotRecord<T> = {
    userId,
    savedAtIso: new Date().toISOString(),
    payload,
  };
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getOfflineSnapshot<T>(userId: string): Promise<OfflineSnapshotRecord<T> | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const req = tx.objectStore(STORE_SNAPSHOTS).get(userId);
    req.onsuccess = () => resolve((req.result as OfflineSnapshotRecord<T> | undefined) || null);
    req.onerror = () => resolve(null);
  });
}

export async function enqueueMutation(params: {
  kind: OfflineMutationItem['kind'];
  label: string;
  endpoint?: string;
  payload: Record<string, unknown>;
  client_event_id?: string;
}): Promise<OfflineMutationItem> {
  const item: OfflineMutationItem = {
    client_event_id: params.client_event_id || createClientEventId('mut'),
    kind: params.kind,
    label: params.label,
    endpoint: params.endpoint || '/api/offline/sync',
    payload: params.payload,
    createdAtIso: new Date().toISOString(),
    status: 'PENDING_SYNC',
  };
  const db = await openDb();
  if (!db) return item;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_MUTATIONS, 'readwrite');
    tx.objectStore(STORE_MUTATIONS).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  return item;
}

export async function listMutations(): Promise<OfflineMutationItem[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MUTATIONS, 'readonly');
    const req = tx.objectStore(STORE_MUTATIONS).getAll();
    req.onsuccess = () => {
      const items = (req.result as OfflineMutationItem[]) || [];
      items.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
      resolve(items);
    };
    req.onerror = () => resolve([]);
  });
}

export async function getPendingMutationCount(): Promise<number> {
  const items = await listMutations();
  return items.filter((item) => item.status === 'PENDING_SYNC').length;
}

export async function updateMutationStatus(
  clientEventId: string,
  status: OfflineMutationStatus,
  errorMessage?: string,
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_MUTATIONS, 'readwrite');
    const store = tx.objectStore(STORE_MUTATIONS);
    const getReq = store.get(clientEventId);
    getReq.onsuccess = () => {
      const existing = getReq.result as OfflineMutationItem | undefined;
      if (!existing) return;
      store.put({
        ...existing,
        status,
        syncedAtIso: status === 'SYNCED' ? new Date().toISOString() : existing.syncedAtIso,
        errorMessage,
      });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
