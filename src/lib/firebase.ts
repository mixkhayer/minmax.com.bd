import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { WorkspaceServiceKey } from './workspaceValidation';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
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

let connectionTested = false;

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
      if (onAuthSuccess) onAuthSuccess(user, null);
    } else if (onAuthFailure) {
      onAuthFailure();
    }
  });
}

/**
 * Google Sign-In has been removed in favor of strictly local/internal ERP authentication.
 * Returns null so external Google OAuth tokens are never requested or cached.
 */
export function getWorkspaceAccessToken(): string | null {
  return null;
}

export function getWorkspaceSessionMeta(): WorkspaceSessionMeta {
  return {
    tokenPresent: false,
    expiresAt: null,
    grantedScopes: [],
    revokedServices: [],
    isExpired: true,
  };
}
