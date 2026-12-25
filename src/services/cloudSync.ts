import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  ChatMessage,
  ChatThread,
  ConversationMoodId,
  DeviceHandoff,
  DeviceKind,
  PinnedMemory,
  ReminderItem,
  ReminderSourceKind,
  ShareableStudioKind,
  SharedStudioRecord,
  StudioHistoryItem,
  StudioItemKind,
  Workspace,
  WorkspaceTask,
} from '../types/chat';
import { DEFAULT_CREATOR_PROFILE, type CreatorProfile } from '../types/creator';

export interface CloudPreferences {
  customInstructions: string;
  defaultWebSearch: boolean;
  enterToSend: boolean;
  selectedProviderId: string;
}

const MAX_DISPLAY_NAME = 120;
const MAX_EMAIL = 254;
const MAX_CUSTOM_INSTRUCTIONS = 2000;
const MAX_PROVIDER_ID = 40;
const MAX_THREAD_TITLE = 120;
const MAX_MESSAGE_TEXT = 50_000;
const MAX_WORKSPACE_NAME = 48;
const MAX_MEMORY_FACT = 400;
const MAX_HANDOFF_TITLE = 120;
const MAX_HANDOFF_PROMPT = 8000;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function sanitizeOptionalId(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function sanitizeProviderId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_PROVIDER_ID);
  return cleaned || 'gemini';
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

export async function ensureUserProfile(
  user: User,
  defaults: CloudPreferences
): Promise<CloudPreferences> {
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<CloudPreferences>;
      return {
        customInstructions:
          typeof data.customInstructions === 'string'
            ? data.customInstructions.slice(0, MAX_CUSTOM_INSTRUCTIONS)
            : defaults.customInstructions,
        defaultWebSearch:
          typeof data.defaultWebSearch === 'boolean'
            ? data.defaultWebSearch
            : defaults.defaultWebSearch,
        enterToSend:
          typeof data.enterToSend === 'boolean'
            ? data.enterToSend
            : defaults.enterToSend,
        selectedProviderId:
          typeof data.selectedProviderId === 'string'
            ? sanitizeProviderId(data.selectedProviderId)
            : defaults.selectedProviderId,
      };
    }

    const payload = {
      ownerId: uid,
      displayName: (user.displayName || 'ONENU User').slice(0, MAX_DISPLAY_NAME),
      email: (user.email || '').slice(0, MAX_EMAIL),
      customInstructions: defaults.customInstructions.slice(0, MAX_CUSTOM_INSTRUCTIONS),
      defaultWebSearch: Boolean(defaults.defaultWebSearch),
      enterToSend: Boolean(defaults.enterToSend),
      selectedProviderId: sanitizeProviderId(defaults.selectedProviderId),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudPreferences(
  user: User,
  prefs: CloudPreferences
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    await updateDoc(ref, {
      displayName: (user.displayName || 'ONENU User').slice(0, MAX_DISPLAY_NAME),
      email: (user.email || '').slice(0, MAX_EMAIL),
      customInstructions: prefs.customInstructions.slice(0, MAX_CUSTOM_INSTRUCTIONS),
      defaultWebSearch: Boolean(prefs.defaultWebSearch),
      enterToSend: Boolean(prefs.enterToSend),
      selectedProviderId: sanitizeProviderId(prefs.selectedProviderId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadCloudThreads(uidRaw: string): Promise<ChatThread[]> {
  const uid = sanitizeId(uidRaw);
  const threadsPath = `users/${uid}/threads`;

  try {
    const q = query(
      collection(db, threadsPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const threads: ChatThread[] = [];

    for (const threadDoc of snap.docs) {
      const data = threadDoc.data();
      const tid = sanitizeId(threadDoc.id);
      const msgsPath = `users/${uid}/threads/${tid}/messages`;
      const mq = query(
        collection(db, msgsPath),
        where('ownerId', '==', uid),
        limit(200)
      );
      const msgSnap = await getDocs(mq);
      const messages: ChatMessage[] = msgSnap.docs
        .map((mDoc) => {
          const m = mDoc.data();
          return {
            id: mDoc.id,
            role: (m.role === 'assistant' ? 'assistant' : 'user') as ChatMessage['role'],
            text: typeof m.text === 'string' ? m.text : '',
            usedWeb: Boolean(m.usedWeb),
            createdAt: toMillis(m.createdAt),
          };
        })
        .sort((a, b) => {
          if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
          if (a.role === b.role) return 0;
          return a.role === 'user' ? -1 : 1;
        });

      const validMoods = new Set<ConversationMoodId>(['companion', 'brainstorm', 'focus', 'unwinding', 'mentor']);
      threads.push({
        id: tid,
        title: typeof data.title === 'string' ? data.title : 'New chat',
        workspaceId:
          typeof data.workspaceId === 'string' && data.workspaceId.trim()
            ? sanitizeId(data.workspaceId)
            : 'general',
        ...(typeof data.mood === 'string' && validMoods.has(data.mood as ConversationMoodId)
          ? { mood: data.mood as ConversationMoodId }
          : {}),
        messages,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      });
    }

    threads.sort((a, b) => b.updatedAt - a.updatedAt);
    return threads;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, threadsPath);
  }
}

export async function saveCloudTurn(
  uidRaw: string,
  threadIdRaw: string,
  titleRaw: string,
  workspaceIdRaw: string,
  isNewThread: boolean,
  userMsg: ChatMessage,
  assistantMsg: ChatMessage,
  mood?: ConversationMoodId
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const threadId = sanitizeId(threadIdRaw);
  const workspaceId = sanitizeId(workspaceIdRaw || 'general');
  const title = (titleRaw.trim() || 'New chat').slice(0, MAX_THREAD_TITLE);
  const threadPath = `users/${uid}/threads/${threadId}`;
  const validMoods = new Set<ConversationMoodId>(['companion', 'brainstorm', 'focus', 'unwinding', 'mentor']);
  const moodField = mood && validMoods.has(mood) ? { mood } : {};

  try {
    const threadRef = doc(db, 'users', uid, 'threads', threadId);

    if (isNewThread) {
      await setDoc(threadRef, {
        ownerId: uid,
        title,
        workspaceId,
        ...moodField,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingSnap = await getDoc(threadRef);
      if (existingSnap.exists()) {
        await updateDoc(threadRef, {
          title,
          workspaceId,
          ...moodField,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(threadRef, {
          ownerId: uid,
          title,
          workspaceId,
          ...moodField,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const userMsgId = sanitizeId(userMsg.id);
    const assistantMsgId = sanitizeId(assistantMsg.id);
    const userMsgRef = doc(db, 'users', uid, 'threads', threadId, 'messages', userMsgId);
    const assistantMsgRef = doc(db, 'users', uid, 'threads', threadId, 'messages', assistantMsgId);

    await setDoc(userMsgRef, {
      ownerId: uid,
      threadId,
      role: 'user',
      text: (userMsg.text || '[Attachment]').slice(0, MAX_MESSAGE_TEXT),
      usedWeb: false,
      createdAt: serverTimestamp(),
    });

    if (assistantMsg.text.trim()) {
      await setDoc(assistantMsgRef, {
        ownerId: uid,
        threadId,
        role: 'assistant',
        text: assistantMsg.text.slice(0, MAX_MESSAGE_TEXT),
        usedWeb: Boolean(assistantMsg.usedWeb),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, threadPath);
  }
}

export async function deleteCloudThread(uidRaw: string, threadIdRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const threadId = sanitizeId(threadIdRaw);
  const threadPath = `users/${uid}/threads/${threadId}`;

  try {
    const msgsPath = `users/${uid}/threads/${threadId}/messages`;
    const mq = query(
      collection(db, msgsPath),
      where('ownerId', '==', uid),
      limit(200)
    );
    const msgSnap = await getDocs(mq);
    for (const mDoc of msgSnap.docs) {
      await deleteDoc(mDoc.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'threads', threadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, threadPath);
  }
}

export async function clearAllCloudThreads(uidRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const threadsPath = `users/${uid}/threads`;

  try {
    const q = query(
      collection(db, threadsPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    for (const tDoc of snap.docs) {
      await deleteCloudThread(uid, tDoc.id);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, threadsPath);
  }
}

/* ---------- Workspaces ---------- */

export async function loadCloudWorkspaces(uidRaw: string): Promise<Workspace[]> {
  const uid = sanitizeId(uidRaw);
  const path = `users/${uid}/workspaces`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ws: Workspace = {
          id: sanitizeId(d.id),
          name: typeof data.name === 'string' ? data.name : 'Workspace',
          instructions: typeof data.instructions === 'string' ? data.instructions : '',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
        if (typeof data.brandPrimary === 'string' && /^#[0-9A-Fa-f]{6}$/.test(data.brandPrimary)) {
          ws.brandPrimary = data.brandPrimary;
        }
        if (typeof data.brandAccent === 'string' && /^#[0-9A-Fa-f]{6}$/.test(data.brandAccent)) {
          ws.brandAccent = data.brandAccent;
        }
        if (
          typeof data.brandFont === 'string' &&
          ['Outfit', 'DM Sans', 'Playfair Display', 'JetBrains Mono'].includes(data.brandFont)
        ) {
          ws.brandFont = data.brandFont as Workspace['brandFont'];
        }
        if (typeof data.brandTagline === 'string') {
          ws.brandTagline = data.brandTagline.slice(0, 120);
        }
        return ws;
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudWorkspace(
  uidRaw: string,
  ws: {
    id: string;
    name: string;
    instructions: string;
    brandPrimary?: string;
    brandAccent?: string;
    brandFont?: Workspace['brandFont'];
    brandTagline?: string;
  },
  isNew: boolean
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const wsId = sanitizeId(ws.id);
  const path = `users/${uid}/workspaces/${wsId}`;
  const ref = doc(db, 'users', uid, 'workspaces', wsId);
  const name = (ws.name.trim() || 'Workspace').slice(0, MAX_WORKSPACE_NAME);
  const instructions = ws.instructions.slice(0, MAX_CUSTOM_INSTRUCTIONS);

  const brandFields: Record<string, string> = {};
  if (typeof ws.brandPrimary === 'string' && /^#[0-9A-Fa-f]{6}$/.test(ws.brandPrimary)) {
    brandFields.brandPrimary = ws.brandPrimary;
  }
  if (typeof ws.brandAccent === 'string' && /^#[0-9A-Fa-f]{6}$/.test(ws.brandAccent)) {
    brandFields.brandAccent = ws.brandAccent;
  }
  if (
    typeof ws.brandFont === 'string' &&
    ['Outfit', 'DM Sans', 'Playfair Display', 'JetBrains Mono'].includes(ws.brandFont)
  ) {
    brandFields.brandFont = ws.brandFont;
  }
  if (typeof ws.brandTagline === 'string') {
    brandFields.brandTagline = ws.brandTagline.trim().slice(0, 120);
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        name,
        instructions,
        ...brandFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          name,
          instructions,
          ...brandFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId: uid,
          name,
          instructions,
          ...brandFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudWorkspace(uidRaw: string, wsIdRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const wsId = sanitizeId(wsIdRaw);
  const path = `users/${uid}/workspaces/${wsId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspaces', wsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Pinned Memory ---------- */

export async function loadCloudMemories(uidRaw: string): Promise<PinnedMemory[]> {
  const uid = sanitizeId(uidRaw);
  const path = `users/${uid}/memories`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: sanitizeId(d.id),
          fact: typeof data.fact === 'string' ? data.fact : '',
          workspaceId:
            typeof data.workspaceId === 'string' && data.workspaceId.trim()
              ? sanitizeId(data.workspaceId)
              : 'all',
          createdAt: toMillis(data.createdAt),
        };
      })
      .filter((m) => m.fact.length > 0)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCloudMemory(
  uidRaw: string,
  memory: { id: string; fact: string; workspaceId: string }
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const memId = sanitizeId(memory.id);
  const fact = memory.fact.trim().slice(0, MAX_MEMORY_FACT);
  if (!fact) return;
  const path = `users/${uid}/memories/${memId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'memories', memId), {
      ownerId: uid,
      fact,
      workspaceId: sanitizeId(memory.workspaceId || 'all'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudMemory(uidRaw: string, memIdRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const memId = sanitizeId(memIdRaw);
  const path = `users/${uid}/memories/${memId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Cross-Device Handoff ---------- */

export function subscribeCloudHandoffs(
  uidRaw: string,
  onUpdate: (items: DeviceHandoff[]) => void
): () => void {
  const uid = sanitizeId(uidRaw);
  const path = `users/${uid}/handoffs`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(15));

  return onSnapshot(
    q,
    (snap) => {
      const items: DeviceHandoff[] = snap.docs
        .map((d) => {
          const data = d.data();
          const dev = data.sourceDevice;
          const sourceDevice: DeviceKind =
            dev === 'mobile' || dev === 'tablet' ? dev : 'desktop';
          return {
            id: sanitizeId(d.id),
            title: typeof data.title === 'string' ? data.title : 'Handoff',
            prompt: typeof data.prompt === 'string' ? data.prompt : '',
            threadId: typeof data.threadId === 'string' ? data.threadId : '',
            sourceDevice,
            status: (data.status === 'opened' ? 'opened' : 'pending') as DeviceHandoff['status'],
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .filter((h) => h.status === 'pending' && h.prompt.length > 0)
        .sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendCloudHandoff(
  uidRaw: string,
  handoff: {
    id: string;
    title: string;
    prompt: string;
    threadId?: string;
    sourceDevice: DeviceKind;
  }
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const id = sanitizeId(handoff.id);
  const path = `users/${uid}/handoffs/${id}`;
  const title = (handoff.title.trim() || 'Sent from another device').slice(0, MAX_HANDOFF_TITLE);
  const prompt = handoff.prompt.trim().slice(0, MAX_HANDOFF_PROMPT);
  if (!prompt) return;

  try {
    await setDoc(doc(db, 'users', uid, 'handoffs', id), {
      ownerId: uid,
      title,
      prompt,
      threadId: sanitizeOptionalId(handoff.threadId),
      sourceDevice: handoff.sourceDevice,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markCloudHandoffOpened(uidRaw: string, idRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const id = sanitizeId(idRaw);
  const path = `users/${uid}/handoffs/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'handoffs', id), {
      status: 'opened',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudHandoff(uidRaw: string, idRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const id = sanitizeId(idRaw);
  const path = `users/${uid}/handoffs/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'handoffs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Live Creator Profile ---------- */

function sanitizeGitHubHandle(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9-]/g, '').slice(0, 39);
  return cleaned || DEFAULT_CREATOR_PROFILE.githubUsername;
}

function sanitizeCreatorString(val: unknown, fallback: string, maxLen = 3000): string {
  if (typeof val !== 'string' || !val.trim()) return fallback;
  let text = val.trim();
  text = text
    .replace(/\b(Secondary School Head of Department|Head of Department \(Secondary School\)|Secondary School HOD|Head of Department|HOD)\b/gi, 'Senior Educational Strategist & Specialist')
    .replace(/\s*\((?:Secondary School|Academic Institution)\)/gi, '')
    .replace(/\bSecondary School\b/gi, 'Academic Institution')
    .replace(/\bself\s+taught\b/gi, 'self-taught')
    .replace(/\band\s+a\s+self-taught\s+software\s+developer\b/gi, 'and Independent Software Architect')
    .replace(/\b(WAEC, NECO, Cambridge, JAMB, etc\.|WAEC, NECO, Cambridge, JAMB|WAEC, NECO, JAMB|WAEC|NECO|JAMB|UTME|JSCE)\b/gi, 'Cambridge Stage 8, IGCSE, SAT, IELTS, and advanced academic curricula')
    .replace(/\(preferred name:[^)]+\)/gi, '')
    .replace(/\bpreferred name:[^\n,.]+/gi, '')
    .replace(/\bThe Silent Syndicate\b/gi, 'literary works and essays')
    .replace(
      /\b(?:founder|co-founder|founded|driving executive leader|executive leader)\s+(?:of|at|behind)\s+(?:the\s+)?(?:Kokoeka\s+Nasa-Okolie\s+Educational\s+Foundation|KokoNasaOkolie\s+Foundation|KONEF)\b/gi,
      'Content Manager and Editor at Kokoeka Nasa-Okolie Educational Foundation (KONEF)'
    )
    .replace(/—|–/g, ' - ')
    .trim();
  return text.slice(0, maxLen);
}

export async function loadCreatorProfile(): Promise<CreatorProfile | null> {
  const path = 'appConfig/creatorProfile';
  const ref = doc(db, 'appConfig', 'creatorProfile');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const fullName = sanitizeCreatorString(d.fullName, DEFAULT_CREATOR_PROFILE.fullName, 120);
    const preferredName = sanitizeCreatorString(d.preferredName, DEFAULT_CREATOR_PROFILE.preferredName, 80);
    const headline = sanitizeCreatorString(d.headline, DEFAULT_CREATOR_PROFILE.headline, 180);
    const role = sanitizeCreatorString(d.role, DEFAULT_CREATOR_PROFILE.role, 160);
    const bio = sanitizeCreatorString(d.bio, DEFAULT_CREATOR_PROFILE.bio, 3000);
    const projectsSummary = sanitizeCreatorString(d.projectsSummary, DEFAULT_CREATOR_PROFILE.projectsSummary, 3000);
    const institution = sanitizeCreatorString(d.institution, DEFAULT_CREATOR_PROFILE.institution, 200);
    const location = sanitizeCreatorString(d.location, DEFAULT_CREATOR_PROFILE.location, 120);

    return {
      fullName,
      preferredName,
      headline,
      location,
      institution,
      role,
      bio,
      projectsSummary,
      githubUsername: sanitizeGitHubHandle(
        typeof d.githubUsername === 'string' ? d.githubUsername : ''
      ),
      websiteUrl:
        typeof d.websiteUrl === 'string' && d.websiteUrl.trim()
          ? d.websiteUrl.trim().slice(0, 240)
          : undefined,
      updatedAt: toMillis(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCreatorProfile(profile: CreatorProfile): Promise<void> {
  const path = 'appConfig/creatorProfile';
  const ref = doc(db, 'appConfig', 'creatorProfile');
  const fullName = (profile.fullName.trim() || DEFAULT_CREATOR_PROFILE.fullName).slice(0, 120);
  const preferredName = (
    profile.preferredName.trim() || DEFAULT_CREATOR_PROFILE.preferredName
  ).slice(0, 80);
  const headline = (profile.headline.trim() || DEFAULT_CREATOR_PROFILE.headline).slice(0, 180);
  const githubUsername = sanitizeGitHubHandle(profile.githubUsername);
  const websiteUrl = (profile.websiteUrl || '').trim().slice(0, 240);

  const mutableFields: Record<string, unknown> = {
    fullName,
    preferredName,
    headline,
    location: profile.location.trim().slice(0, 120),
    institution: profile.institution.trim().slice(0, 200),
    role: profile.role.trim().slice(0, 160),
    bio: profile.bio.trim().slice(0, 3000),
    projectsSummary: profile.projectsSummary.trim().slice(0, 3000),
    githubUsername,
    websiteUrl,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------- Persistent Studio Work History ---------- */

const MAX_STUDIO_TITLE = 180;
const MAX_STUDIO_SUMMARY = 1000;
const VALID_STUDIO_KINDS = new Set<StudioItemKind>(['slides', 'document', 'meeting', 'research']);

/** Strip undefined values and any large base64 data URIs so Firestore writes stay clean and compact. */
function stripForFirestore(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === undefined || typeof value === 'function') return undefined;
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') || value.startsWith('data:audio/')) {
      return undefined;
    }
    return value.length > 20000 ? value.slice(0, 20000) : value;
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const item of value.slice(0, 80)) {
      const cleaned = stripForFirestore(item, depth + 1);
      if (cleaned !== undefined) out.push(cleaned);
    }
    return out;
  }
  if (typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src)) {
      if (k === 'logoDataUrl' || k === 'previewUrl') continue;
      const cleaned = stripForFirestore(v, depth + 1);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return undefined;
}

export async function loadCloudStudioItems(uidRaw: string): Promise<StudioHistoryItem[]> {
  const uid = sanitizeId(uidRaw);
  const path = `users/${uid}/studioItems`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const kind = VALID_STUDIO_KINDS.has(data.kind as StudioItemKind)
          ? (data.kind as StudioItemKind)
          : 'document';
        return {
          id: sanitizeId(d.id),
          kind,
          title: typeof data.title === 'string' ? data.title : 'Untitled item',
          summary: typeof data.summary === 'string' ? data.summary : '',
          workspaceId:
            typeof data.workspaceId === 'string' && data.workspaceId.trim()
              ? sanitizeId(data.workspaceId)
              : 'general',
          tags: Array.isArray(data.tags)
            ? data.tags
                .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
                .map((t) => t.trim().slice(0, 32))
                .slice(0, 12)
            : [],
          payload: (data.payload || {}) as StudioHistoryItem['payload'],
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudStudioItem(
  uidRaw: string,
  item: StudioHistoryItem
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const itemId = sanitizeId(item.id);
  const path = `users/${uid}/studioItems/${itemId}`;
  const ref = doc(db, 'users', uid, 'studioItems', itemId);
  const kind: StudioItemKind = VALID_STUDIO_KINDS.has(item.kind) ? item.kind : 'document';
  const title = (item.title.trim() || 'Untitled item').slice(0, MAX_STUDIO_TITLE);
  const summary = (item.summary || '').trim().slice(0, MAX_STUDIO_SUMMARY);
  const workspaceId = sanitizeId(item.workspaceId || 'general');
  const tags = Array.isArray(item.tags)
    ? Array.from(
        new Set(
          item.tags
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 32))
        )
      ).slice(0, 12)
    : [];
  const cleanedPayload = (stripForFirestore(item.payload) || {}) as Record<string, unknown>;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title,
        summary,
        workspaceId,
        tags,
        payload: cleanedPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        kind,
        title,
        summary,
        workspaceId,
        tags,
        payload: cleanedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudStudioItem(uidRaw: string, itemIdRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const itemId = sanitizeId(itemIdRaw);
  const path = `users/${uid}/studioItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studioItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Thread Mood Persistence ---------- */

export async function updateCloudThreadMood(
  uidRaw: string,
  threadIdRaw: string,
  mood: ConversationMoodId
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const threadId = sanitizeId(threadIdRaw);
  const path = `users/${uid}/threads/${threadId}`;
  const ref = doc(db, 'users', uid, 'threads', threadId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      mood,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ---------- Gentle Check-Ins & Reminders ---------- */

const VALID_REMINDER_SOURCES = new Set<ReminderSourceKind>(['manual', 'meeting', 'voice', 'chat']);

export async function loadCloudReminders(uidRaw: string): Promise<ReminderItem[]> {
  const uid = sanitizeId(uidRaw);
  const path = `users/${uid}/reminders`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const sourceKind = VALID_REMINDER_SOURCES.has(data.sourceKind as ReminderSourceKind)
          ? (data.sourceKind as ReminderSourceKind)
          : 'manual';
        return {
          id: sanitizeId(d.id),
          title: typeof data.title === 'string' ? data.title : 'Check-in',
          note: typeof data.note === 'string' ? data.note : '',
          dueAtMs: typeof data.dueAtMs === 'number' ? Math.round(data.dueAtMs) : Date.now(),
          sourceKind,
          sourceId: typeof data.sourceId === 'string' ? sanitizeOptionalId(data.sourceId) : '',
          status: (data.status === 'done' ? 'done' : 'open') as ReminderItem['status'],
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => a.dueAtMs - b.dueAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudReminder(uidRaw: string, item: ReminderItem): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const reminderId = sanitizeId(item.id);
  const path = `users/${uid}/reminders/${reminderId}`;
  const ref = doc(db, 'users', uid, 'reminders', reminderId);
  const title = (item.title.trim() || 'Check-in').slice(0, 180);
  const note = (item.note || '').trim().slice(0, 1000);
  const dueAtMs = Math.max(0, Math.round(item.dueAtMs || Date.now()));
  const status: ReminderItem['status'] = item.status === 'done' ? 'done' : 'open';
  const sourceKind: ReminderSourceKind = VALID_REMINDER_SOURCES.has(item.sourceKind)
    ? item.sourceKind
    : 'manual';
  const sourceId = sanitizeOptionalId(item.sourceId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title,
        note,
        dueAtMs,
        status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        title,
        note,
        dueAtMs,
        sourceKind,
        sourceId,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudReminder(uidRaw: string, reminderIdRaw: string): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const reminderId = sanitizeId(reminderIdRaw);
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Shareable Read-Only Links ---------- */

const VALID_SHARE_KINDS = new Set<ShareableStudioKind>(['slides', 'document', 'research']);

export async function publishSharedStudioItem(
  uidRaw: string,
  input: {
    id: string;
    kind: ShareableStudioKind;
    title: string;
    summary: string;
    payload: SharedStudioRecord['payload'];
  }
): Promise<string> {
  const uid = sanitizeId(uidRaw);
  const shareId = sanitizeId(input.id);
  const path = `sharedItems/${shareId}`;
  const kind: ShareableStudioKind = VALID_SHARE_KINDS.has(input.kind) ? input.kind : 'document';
  const title = (input.title.trim() || 'Shared ONENU Creation').slice(0, MAX_STUDIO_TITLE);
  const summary = (input.summary || '').trim().slice(0, MAX_STUDIO_SUMMARY);
  const cleanedPayload = (stripForFirestore(input.payload) || {}) as Record<string, unknown>;

  try {
    await setDoc(doc(db, 'sharedItems', shareId), {
      ownerId: uid,
      kind,
      title,
      summary,
      payload: cleanedPayload,
      createdAt: serverTimestamp(),
    });
    return shareId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSharedStudioItem(shareIdRaw: string): Promise<SharedStudioRecord | null> {
  const shareId = sanitizeId(shareIdRaw);
  const path = `sharedItems/${shareId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedItems', shareId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const kind = VALID_SHARE_KINDS.has(data.kind as ShareableStudioKind)
      ? (data.kind as ShareableStudioKind)
      : 'document';
    return {
      id: shareId,
      kind,
      title: typeof data.title === 'string' ? data.title : 'Shared ONENU Work',
      summary: typeof data.summary === 'string' ? data.summary : '',
      payload: (data.payload || {}) as SharedStudioRecord['payload'],
      createdAt: toMillis(data.createdAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteSharedStudioItem(shareIdRaw: string): Promise<void> {
  const shareId = sanitizeId(shareIdRaw);
  const path = `sharedItems/${shareId}`;
  try {
    await deleteDoc(doc(db, 'sharedItems', shareId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Per-Workspace Project Task Checklists ---------- */

export async function loadCloudWorkspaceTasks(uidRaw: string): Promise<WorkspaceTask[]> {
  const uid = sanitizeId(uidRaw);
  const path = `users/${uid}/workspaceTasks`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: sanitizeId(d.id),
          title: typeof data.title === 'string' ? data.title : 'Project task',
          workspaceId: sanitizeId(
            typeof data.workspaceId === 'string' ? data.workspaceId : 'general'
          ),
          done: Boolean(data.done),
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return b.updatedAt - a.updatedAt;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudWorkspaceTask(
  uidRaw: string,
  task: WorkspaceTask
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const taskId = sanitizeId(task.id);
  const path = `users/${uid}/workspaceTasks/${taskId}`;
  const ref = doc(db, 'users', uid, 'workspaceTasks', taskId);
  const title = (task.title.trim() || 'Project task').slice(0, 180);
  const workspaceId = sanitizeId(task.workspaceId || 'general');
  const done = Boolean(task.done);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title,
        done,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        title,
        workspaceId,
        done,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudWorkspaceTask(
  uidRaw: string,
  taskIdRaw: string
): Promise<void> {
  const uid = sanitizeId(uidRaw);
  const taskId = sanitizeId(taskIdRaw);
  const path = `users/${uid}/workspaceTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspaceTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}



