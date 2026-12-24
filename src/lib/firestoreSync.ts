import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ConcernCode,
  ErpLinkModule,
  FIELD_LIMITS,
  ID_PATTERN,
  sanitizeRackNoteInput,
  sanitizeWorkspaceLinkInput,
  WorkspaceLinkType,
} from './workspaceValidation';

export interface WorkspaceLinkDoc {
  id: string;
  ownerUid: string;
  workspaceType: WorkspaceLinkType;
  googleFileId: string;
  title: string;
  erpModule: ErpLinkModule;
  webViewUrl: string;
  status: 'active' | 'archived';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RackProjectNoteDoc {
  id: string;
  ownerUid: string;
  title: string;
  concernCode: ConcernCode;
  summary: string;
  linkedDocId: string;
  status: 'open' | 'archived';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function subscribeWorkspaceLinks(
  uid: string,
  onData: (items: WorkspaceLinkDoc[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'workspace_links';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WorkspaceLinkDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WorkspaceLinkDoc, 'id'>),
      }));
      items.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeRackProjectNotes(
  uid: string,
  onData: (items: RackProjectNoteDoc[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'rack_project_notes';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: RackProjectNoteDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RackProjectNoteDoc, 'id'>),
      }));
      items.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function saveWorkspaceLinkToFirestore(input: {
  workspaceType: WorkspaceLinkType;
  googleFileId: string;
  title: string;
  erpModule: ErpLinkModule;
  webViewUrl: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid || !ID_PATTERN.test(uid)) {
    throw new Error('Local workspace authentication is required to save linked documents.');
  }
  const check = sanitizeWorkspaceLinkInput(input);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const safeId = `wl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`.slice(0, 128);
  const path = `workspace_links/${safeId}`;
  try {
    await setDoc(doc(db, 'workspace_links', safeId), {
      ownerUid: uid,
      workspaceType: check.data.workspaceType,
      googleFileId: check.data.googleFileId,
      title: check.data.title,
      erpModule: check.data.erpModule,
      webViewUrl: check.data.webViewUrl,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function archiveWorkspaceLink(linkId: string): Promise<void> {
  const path = `workspace_links/${linkId}`;
  try {
    await updateDoc(doc(db, 'workspace_links', linkId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkspaceLink(linkId: string): Promise<void> {
  const path = `workspace_links/${linkId}`;
  try {
    await deleteDoc(doc(db, 'workspace_links', linkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveUserWorkspacePreference(
  displayName: string,
  preferredConcern: ConcernCode
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !ID_PATTERN.test(uid)) return;
  const safeName = (displayName || 'MinMax Member').trim().slice(0, FIELD_LIMITS.displayNameMax);
  const path = `user_settings/${uid}`;
  try {
    await setDoc(
      doc(db, 'user_settings', uid),
      {
        ownerUid: uid,
        displayName: safeName || 'MinMax Member',
        preferredConcern,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createRackProjectNote(input: {
  title: string;
  concernCode: ConcernCode;
  summary: string;
  linkedDocId?: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid || !ID_PATTERN.test(uid)) {
    throw new Error('Local workspace authentication is required to save project notes.');
  }
  const check = sanitizeRackNoteInput(input);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const safeId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`.slice(0, 128);
  const path = `rack_project_notes/${safeId}`;
  try {
    await setDoc(doc(db, 'rack_project_notes', safeId), {
      ownerUid: uid,
      title: check.data.title,
      concernCode: check.data.concernCode,
      summary: check.data.summary,
      linkedDocId: check.data.linkedDocId,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function archiveRackProjectNote(noteId: string): Promise<void> {
  const path = `rack_project_notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'rack_project_notes', noteId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
