import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}

// Keep Google Workspace access token strictly in memory — never in localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
const workspaceListeners = new Set<(connected: boolean) => void>();

function notifyWorkspaceListeners() {
  const connected = Boolean(cachedAccessToken);
  for (const listener of workspaceListeners) {
    listener(connected);
  }
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedAccessToken = null;
    notifyWorkspaceListeners();
  }
});

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export function subscribeWorkspaceConnection(listener: (connected: boolean) => void): () => void {
  workspaceListeners.add(listener);
  listener(Boolean(cachedAccessToken));
  return () => {
    workspaceListeners.delete(listener);
  };
}

export function clearWorkspaceAccessToken(): void {
  cachedAccessToken = null;
  notifyWorkspaceListeners();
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function googleSignIn() {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedAccessToken = credential.accessToken;
    notifyWorkspaceListeners();
  }
  return result;
}

export async function reconnectWorkspace(): Promise<string> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Workspace access permission.');
  }
  cachedAccessToken = credential.accessToken;
  notifyWorkspaceListeners();
  return cachedAccessToken;
}

export async function signOutUser() {
  cachedAccessToken = null;
  notifyWorkspaceListeners();
  await signOut(auth);
}
