import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  computeRemainingScopesAfterRevoke,
  WORKSPACE_SERVICE_SCOPE_MAP,
  WorkspaceServiceKey,
} from './workspaceValidation';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_OAUTH_CLIENT_ID =
  (firebaseConfig as typeof firebaseConfig & { oAuthClientId?: string }).oAuthClientId || '';
export const FIREBASE_DATABASE_ID =
  (firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  '(default)';

const app = initializeApp(firebaseConfig);
const configuredDatabaseId = (
  firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string }
).firestoreDatabaseId;
export const db = configuredDatabaseId
  ? getFirestore(app, configuredDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  // Google Drive & Google Picker
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  // Google Slides
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/presentations.readonly',
  // Google Sheets
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  // Google Docs
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  // Google Chat
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.reactions',
  'https://www.googleapis.com/auth/chat.messages.reactions.create',
  'https://www.googleapis.com/auth/chat.messages.reactions.readonly',
  'https://www.googleapis.com/auth/chat.spaces',
  'https://www.googleapis.com/auth/chat.spaces.create',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.memberships',
  'https://www.googleapis.com/auth/chat.memberships.readonly',
  // Google Forms
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  // Gmail
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  // Google Calendar
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  // Google Tasks
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
  // Google Meet
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  // Google Contacts & People
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  // Google Classroom
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
] as const;

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt: number | null = null;
let cachedGrantedScopes: string[] = [];
let cachedRevokedServices: WorkspaceServiceKey[] = [];
let connectionTested = false;

export interface GoogleWorkspaceSignInOptions {
  forceAccountSelect?: boolean;
  incrementalScopes?: readonly string[];
  includeGrantedScopes?: boolean;
  reauthorizeServiceKey?: WorkspaceServiceKey;
}

export interface GoogleWorkspaceSignInResult {
  user: User;
  accessToken: string;
  grantedScopes: string[];
  expiresAt: number | null;
}

export interface WorkspaceSessionMeta {
  tokenPresent: boolean;
  expiresAt: number | null;
  grantedScopes: string[];
  revokedServices: WorkspaceServiceKey[];
  isExpired: boolean;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}

export function initWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthFailure?: () => void
): () => void {
  void testFirestoreConnection();
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedTokenExpiresAt = null;
      cachedGrantedScopes = [];
      cachedRevokedServices = [];
      if (onAuthFailure) onAuthFailure();
    }
  });
}

export async function inspectGoogleTokenScopes(
  accessToken: string
): Promise<{ grantedScopes: string[]; expiresAt: number | null }> {
  const fallbackExpires = Date.now() + 55 * 60 * 1000;
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return {
        grantedScopes: cachedGrantedScopes,
        expiresAt: cachedTokenExpiresAt ?? fallbackExpires,
      };
    }
    const payload = (await res.json()) as { scope?: string; expires_in?: string | number };
    const scopes = typeof payload.scope === 'string'
      ? payload.scope.split(/\s+/).filter(Boolean)
      : [];
    const expSec = Number(payload.expires_in);
    const expiresAt = Number.isFinite(expSec) && expSec > 0 ? Date.now() + expSec * 1000 : fallbackExpires;
    return { grantedScopes: scopes, expiresAt };
  } catch {
    return {
      grantedScopes: cachedGrantedScopes,
      expiresAt: cachedTokenExpiresAt ?? fallbackExpires,
    };
  }
}

export async function googleSignIn(
  options: GoogleWorkspaceSignInOptions = {}
): Promise<GoogleWorkspaceSignInResult> {
  try {
    isSigningIn = true;
    const scopedProvider = new GoogleAuthProvider();
    const targetScopes =
      options.incrementalScopes && options.incrementalScopes.length > 0
        ? options.incrementalScopes
        : WORKSPACE_SCOPES;

    for (const scope of targetScopes) {
      scopedProvider.addScope(scope);
    }

    const customParams: Record<string, string> = {};
    if (options.includeGrantedScopes !== false) {
      customParams.include_granted_scopes = 'true';
    }
    if (options.forceAccountSelect) {
      customParams.prompt = 'select_account consent';
    } else if (options.incrementalScopes && options.incrementalScopes.length > 0) {
      customParams.prompt = 'consent';
    }
    if (Object.keys(customParams).length > 0) {
      scopedProvider.setCustomParameters(customParams);
    }

    const result = await signInWithPopup(auth, scopedProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google Workspace OAuth access token from sign-in.');
    }

    cachedAccessToken = credential.accessToken;
    const inspected = await inspectGoogleTokenScopes(cachedAccessToken);
    cachedGrantedScopes =
      inspected.grantedScopes.length > 0
        ? inspected.grantedScopes
        : Array.from(new Set([...cachedGrantedScopes, ...targetScopes]));
    cachedTokenExpiresAt = inspected.expiresAt;

    if (options.reauthorizeServiceKey) {
      cachedRevokedServices = cachedRevokedServices.filter((k) => k !== options.reauthorizeServiceKey);
    } else if (!options.incrementalScopes || options.incrementalScopes.length === 0) {
      cachedRevokedServices = [];
    }

    return {
      user: result.user,
      accessToken: cachedAccessToken,
      grantedScopes: cachedGrantedScopes,
      expiresAt: cachedTokenExpiresAt,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function revokeGoogleWorkspaceAccess(options?: {
  serviceKey?: WorkspaceServiceKey;
  scopesToRemove?: readonly string[];
}): Promise<{ revokedAtGoogle: boolean; remainingScopes: string[] }> {
  let revokedAtGoogle = false;
  const tokenToRevoke = cachedAccessToken;
  if (tokenToRevoke) {
    try {
      const res = await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `token=${encodeURIComponent(tokenToRevoke)}`,
      });
      revokedAtGoogle = res.ok;
    } catch {
      revokedAtGoogle = false;
    }
  }

  cachedAccessToken = null;
  cachedTokenExpiresAt = null;

  if (options?.serviceKey) {
    const svcDef = WORKSPACE_SERVICE_SCOPE_MAP.find((s) => s.key === options.serviceKey);
    const scopesToStrip = options.scopesToRemove ?? svcDef?.requiredScopes ?? [];
    const { remainingScopes } = computeRemainingScopesAfterRevoke(cachedGrantedScopes, scopesToStrip);
    cachedGrantedScopes = remainingScopes;
    if (!cachedRevokedServices.includes(options.serviceKey)) {
      cachedRevokedServices = [...cachedRevokedServices, options.serviceKey];
    }
    return { revokedAtGoogle, remainingScopes };
  }

  cachedGrantedScopes = [];
  cachedRevokedServices = [];
  await auth.signOut();
  return { revokedAtGoogle, remainingScopes: [] };
}

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export function getWorkspaceSessionMeta(): WorkspaceSessionMeta {
  const isExpired =
    cachedTokenExpiresAt !== null ? Date.now() >= cachedTokenExpiresAt : !cachedAccessToken;
  return {
    tokenPresent: Boolean(cachedAccessToken),
    expiresAt: cachedTokenExpiresAt,
    grantedScopes: [...cachedGrantedScopes],
    revokedServices: [...cachedRevokedServices],
    isExpired,
  };
}

export async function logoutGoogleWorkspace(): Promise<void> {
  cachedAccessToken = null;
  cachedTokenExpiresAt = null;
  cachedGrantedScopes = [];
  cachedRevokedServices = [];
  await auth.signOut();
}
