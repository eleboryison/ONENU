import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Bell,
  Briefcase,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  ImagePlus,
  Loader2,
  Menu,
  MessageSquarePlus,
  Mic,
  MicOff,
  Monitor,
  PanelRightOpen,
  Plus,
  ScanEye,
  Smartphone,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AboutOnenuModal } from './components/AboutOnenuModal';
import { ByokOnboardingCard } from './components/ByokOnboardingCard';
import { CanvasPanel } from './components/CanvasPanel';
import { CompanionHome } from './components/CompanionHome';
import { DailyBriefingModal } from './components/DailyBriefingModal';
import { DocumentStudioModal } from './components/DocumentStudioModal';
import { FilesDrawer } from './components/FilesDrawer';
import { MeetingCopilotModal } from './components/MeetingCopilotModal';
import { MemoryModal } from './components/MemoryModal';
import { MessageItem } from './components/MessageItem';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnenuLogo, OnenuWordmark } from './components/OnenuLogo';
import { OnenuStudioHubModal } from './components/OnenuStudioHubModal';
import { PluginsModal } from './components/PluginsModal';
import { PreziStudioModal } from './components/PreziStudioModal';
import { RemindersDrawer } from './components/RemindersDrawer';
import { ResearchDossierModal } from './components/ResearchDossierModal';
import { ScreenPanel } from './components/ScreenPanel';
import { SettingsModal } from './components/SettingsModal';
import { SharedViewPage } from './components/SharedViewPage';
import { Sidebar } from './components/Sidebar';
import { SignInScreen } from './components/SignInScreen';
import { StudioLibraryModal } from './components/StudioLibraryModal';
import { VoiceModeOverlay } from './components/VoiceModeOverlay';
import { WorkspaceConfirmDialog, WorkspaceHubModal } from './components/WorkspaceModal';
import { WorkspaceTasksModal } from './components/WorkspaceTasksModal';
import {
  auth,
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  googleSignIn,
  signOutUser,
  subscribeWorkspaceConnection,
  testConnection,
} from './firebase';
import { ensureWorkspaceTokenInteractive } from './services/workspace';
import {
  addCloudMemory,
  clearAllCloudThreads,
  deleteCloudHandoff,
  deleteCloudMemory,
  deleteCloudReminder,
  deleteCloudStudioItem,
  deleteCloudThread,
  deleteCloudWorkspace,
  deleteCloudWorkspaceTask,
  ensureUserProfile,
  loadCloudMemories,
  loadCloudReminders,
  loadCloudStudioItems,
  loadCloudThreads,
  loadCloudWorkspaces,
  loadCloudWorkspaceTasks,
  markCloudHandoffOpened,
  publishSharedStudioItem,
  saveCloudPreferences,
  saveCloudReminder,
  saveCloudStudioItem,
  saveCloudTurn,
  saveCloudWorkspace,
  saveCloudWorkspaceTask,
  sendCloudHandoff,
  subscribeCloudHandoffs,
  updateCloudThreadMood,
} from './services/cloudSync';
import { exportPreziToPptx, exportStructuredDoc, markdownToStructuredDoc } from './services/exporters';
import type {
  BrandFontPairing,
  CanvasDocument,
  ChatImage,
  ChatMessage,
  ChatThread,
  ConversationMoodId,
  DeviceHandoff,
  DeviceKind,
  GroundingSource,
  MeetingRecord,
  PinnedMemory,
  PreziDeck,
  ProviderInfo,
  ReminderItem,
  ResearchDossier,
  SavedFile,
  ShareableStudioKind,
  SharedStudioRecord,
  StructuredDocData,
  StudioHistoryItem,
  StudioItemKind,
  Workspace,
  WorkspaceMutationAction,
  WorkspaceTask,
} from './types/chat';
import { resolveBrandKit, saveWorkspaceLogo } from './utils/brandStorage';
import { deriveThreadTitle, isGenericGreetingText } from './utils/threadCaption';
import { extractImplicitMemories } from './utils/memoryExtractor';
import {
  loadLocalWorkspaceTasks,
  mergeWorkspaceTasks,
  saveLocalWorkspaceTasks,
} from './utils/workspaceTasks';
import {
  deleteSavedFile,
  getAllSavedFiles,
  processUploadedFile,
  putSavedFile,
} from './utils/filesDb';
import {
  getSavedGeminiVoice,
  getSavedVoicePersonaId,
  getVoicePersona,
  playGeminiSpeech,
  stopGeminiSpeech,
  stripMarkdownForSpeech,
  transcribeAudioBlob,
  unlockGeminiAudio,
  type VoicePersonaId,
} from './utils/geminiVoice';
import { hasAnySavedApiKey } from './utils/byok';
import {
  buildQuietMemoryContext,
  updateQuietMemoryFromMessage,
} from './utils/quietMemory';
import type { CoPilotPillAction } from './utils/messageEnhancers';
import { copyTextToClipboard } from './utils/media';
import {
  CONVERSATION_MOODS,
  getMoodConfig,
  loadDefaultMood,
  saveDefaultMood,
} from './utils/moods';
import {
  formatReminderDue,
  loadLocalReminders,
  mergeReminders,
  saveLocalReminders,
} from './utils/reminders';
import {
  loadLocalStudioHistory,
  mergeStudioHistories,
  saveLocalStudioHistory,
} from './utils/studioHistory';
import { deleteVaultItem, loadVaultItems } from './utils/offlineVault';
import {
  captureVideoFrame,
  fileToChatImage,
  loadThreads,
  makeId,
  saveThreads,
  supportsLiveScreenCapture,
} from './utils/media';
import { buildNewChatPrompt } from './utils/newChatPrompt';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function deriveCanvasTitle(text: string): string {
  const firstHeading = text.match(/^#{1,4}\s+(.+)$/m)?.[1];
  const candidate = (firstHeading || text.split(/\r?\n/).find((l) => l.trim()) || 'ONENU Note')
    .replace(/[*_`>#]/g, '')
    .trim();
  return candidate.length > 64 ? `${candidate.slice(0, 64)}…` : candidate || 'ONENU Note';
}

function detectDeviceKind(): DeviceKind {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function computeVideoSignature(video: HTMLVideoElement): Uint8Array | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const w = 32;
  const h = 18;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const sig = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    sig[i] = Math.round((data[o] + data[o + 1] + data[o + 2]) / 3);
  }
  return sig;
}

type SidebarPage =
  | 'files'
  | 'memory'
  | 'briefing'
  | 'tasks'
  | 'reminders'
  | 'workspace'
  | 'plugins'
  | 'about'
  | 'settings';

const ALL_SIDEBAR_PAGES: SidebarPage[] = [
  'files',
  'memory',
  'briefing',
  'tasks',
  'reminders',
  'workspace',
  'plugins',
  'about',
  'settings',
];

function hasVisualChange(prev: Uint8Array | null, next: Uint8Array): boolean {
  if (!prev || prev.length !== next.length) return true;
  let sumDelta = 0;
  let changedPixels = 0;
  for (let i = 0; i < next.length; i++) {
    const d = Math.abs(next[i] - prev[i]);
    sumDelta += d;
    if (d > 18) changedPixels++;
  }
  const avgDelta = sumDelta / next.length;
  return avgDelta > 4.5 || changedPixels / next.length > 0.04;
}

const COMPOSER_PLACEHOLDERS = [
  'Ask Onenu...',
  'Go ahead, say something...',
  "What's on your mind...",
];

function pickWeightedPlaceholder(): number {
  const r = Math.random();
  if (r < 0.6) return 0; // ~60% "Ask Onenu..."
  if (r < 0.8) return 1; // ~20% "Go ahead, say something..."
  return 2; // ~20% "What's on your mind..."
}

export default function App() {
  const [sharedViewId, setSharedViewId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('share');
    return raw && raw.trim() ? raw.trim() : null;
  });
  const [user, setUser] = useState<User | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'error'>('synced');
  const cloudReadyRef = useRef(false);
  const prefsSaveTimerRef = useRef<number | null>(null);

  const [threads, setThreads] = useState<ChatThread[]>(() => loadThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('clearview_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [screenPanelOpen, setScreenPanelOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvasDoc, setCanvasDoc] = useState<CanvasDocument | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<
    'api-keys' | 'voice' | 'memory' | null
  >(null);
  const [voicePersonaId, setVoicePersonaId] = useState<VoicePersonaId>(() =>
    getSavedVoicePersonaId()
  );
  const [filesOpen, setFilesOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [workspaceHubOpen, setWorkspaceHubOpen] = useState(false);
  const [workspaceHubTab, setWorkspaceHubTab] = useState<'drive' | 'gmail' | 'calendar'>('drive');
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(() =>
    Boolean(getWorkspaceAccessToken())
  );
  const [workspaceConnecting, setWorkspaceConnecting] = useState(false);
  const [studioHubOpen, setStudioHubOpen] = useState(false);
  const [preziOpen, setPreziOpen] = useState(false);
  const [activeDeck, setActiveDeck] = useState<PreziDeck | null>(null);
  const [docStudioOpen, setDocStudioOpen] = useState(false);
  const [activeStructuredDoc, setActiveStructuredDoc] = useState<StructuredDocData | null>(null);
  const [meetingCopilotOpen, setMeetingCopilotOpen] = useState(false);
  const [activeMeeting, setActiveMeeting] = useState<MeetingRecord | null>(null);
  const [researchDossierOpen, setResearchDossierOpen] = useState(false);
  const [activeDossier, setActiveDossier] = useState<ResearchDossier | null>(null);
  const [studioHistory, setStudioHistory] = useState<StudioHistoryItem[]>(() =>
    loadLocalStudioHistory()
  );
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminders, setReminders] = useState<ReminderItem[]>(() => loadLocalReminders());
  const [workspaceTasks, setWorkspaceTasks] = useState<WorkspaceTask[]>(() =>
    loadLocalWorkspaceTasks()
  );
  const [tasksOpen, setTasksOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const sidebarHistoryRef = useRef<SidebarPage[]>([]);
  const sidebarPageOpenRef = useRef<Record<SidebarPage, boolean>>({
    files: false,
    memory: false,
    briefing: false,
    tasks: false,
    reminders: false,
    workspace: false,
    plugins: false,
    about: false,
    settings: false,
  });
  sidebarPageOpenRef.current = {
    files: filesOpen,
    memory: memoryOpen,
    briefing: briefingOpen,
    tasks: tasksOpen,
    reminders: remindersOpen,
    workspace: workspaceHubOpen,
    plugins: pluginsOpen,
    about: aboutOpen,
    settings: settingsOpen,
  };

  const setSidebarPageOpen = useCallback((page: SidebarPage, open: boolean) => {
    switch (page) {
      case 'files':
        setFilesOpen(open);
        break;
      case 'memory':
        setMemoryOpen(open);
        break;
      case 'briefing':
        setBriefingOpen(open);
        break;
      case 'tasks':
        setTasksOpen(open);
        break;
      case 'reminders':
        setRemindersOpen(open);
        break;
      case 'workspace':
        setWorkspaceHubOpen(open);
        break;
      case 'plugins':
        setPluginsOpen(open);
        break;
      case 'about':
        setAboutOpen(open);
        break;
      case 'settings':
        setSettingsOpen(open);
        if (!open) setSettingsInitialSection(null);
        break;
    }
  }, []);

  const [defaultMood, setDefaultMood] = useState<ConversationMoodId>(() => loadDefaultMood());
  const [toneSubmenuOpen, setToneSubmenuOpen] = useState(false);
  const [newChatSeq, setNewChatSeq] = useState(() => Math.floor(Math.random() * 10_000));
  const [shareLinkDialog, setShareLinkDialog] = useState<{ title: string; url: string } | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [studioBusyLabel, setStudioBusyLabel] = useState<string | null>(null);
  const [studioBusyProgress, setStudioBusyProgress] = useState<number | null>(null);
  const [pendingWsAction, setPendingWsAction] = useState<WorkspaceMutationAction | null>(null);
  const [toastNotice, setToastNotice] = useState<{ title: string; linkUrl?: string } | null>(null);
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'all';
    return localStorage.getItem('onenu_active_workspace') || 'all';
  });
  const [memories, setMemories] = useState<PinnedMemory[]>([]);
  const [handoffs, setHandoffs] = useState<DeviceHandoff[]>([]);
  const handoffUnsubRef = useRef<(() => void) | null>(null);

  const [savedFiles, setSavedFiles] = useState<SavedFile[]>([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [fileUploadError, setFileUploadError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [customInstructions, setCustomInstructions] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('onenu_custom_instructions') || '';
  });
  const [defaultWebSearch, setDefaultWebSearch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('onenu_default_web') !== 'false';
  });
  const [enterToSend, setEnterToSend] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('onenu_enter_send') !== 'false';
  });
  const [webSearch, setWebSearch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('onenu_default_web') !== 'false';
  });
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'gemini';
    return localStorage.getItem('clearview_provider') || 'gemini';
  });
  const [attachments, setAttachments] = useState<ChatImage[]>([]);
  const [recentCaptures, setRecentCaptures] = useState<ChatImage[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  screenStreamRef.current = screenStream;
  const [screenError, setScreenError] = useState<string | null>(null);
  const [autoCapture, setAutoCapture] = useState(true);
  const [watchEnabled, setWatchEnabled] = useState(false);
  const [watchRule, setWatchRule] = useState('');
  const [watchStatus, setWatchStatus] = useState<'idle' | 'watching' | 'checking' | 'paused'>('idle');
  const [lastWatchAlert, setLastWatchAlert] = useState<{
    title: string;
    summary: string;
    at: number;
  } | null>(null);
  const lastWatchSigRef = useRef<Uint8Array | null>(null);
  const recentWatchAlertsRef = useRef<string[]>([]);
  const canShareLive = useMemo(() => supportsLiveScreenCapture(), []);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [streamingStatus, setStreamingStatus] = useState('');

  const [loadingSpeechMessageId, setLoadingSpeechMessageId] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);
  const hasSpeechInput = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const canRecordAudio = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined',
    []
  );
  const hasSpeechOutput = true;
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [placeholderIdx, setPlaceholderIdx] = useState(() => pickWeightedPlaceholder());

  const [previewImage, setPreviewImage] = useState<ChatImage | null>(null);

  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const draftBeforeSpeechRef = useRef('');
  const pendingVoiceReplyRef = useRef(false);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const composerDictationCancelledRef = useRef(false);

  const deactivateCompetingActivities = useCallback(
    (
      except?:
        | 'voice_mode'
        | 'prezi'
        | 'doc_studio'
        | 'meeting'
        | 'research'
        | 'studio_hub'
        | 'library'
        | 'canvas'
        | 'screen_panel'
        | 'composer_voice'
        | 'chat_stream'
        | 'sidebar_modal'
    ) => {
      setComposerMenuOpen(false);
      setToneSubmenuOpen(false);

      if (except !== 'composer_voice') {
        composerDictationCancelledRef.current = true;
        recognitionRef.current?.stop();
        recognitionRef.current = null;
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            // ignore stop errors
          }
        }
        setIsListening(false);
        pendingVoiceReplyRef.current = false;
      }

      if (except !== 'chat_stream') {
        stopGeminiSpeech();
        setLoadingSpeechMessageId(null);
        setSpeakingMessageId(null);
      }

      if (
        except !== 'chat_stream' &&
        except !== 'canvas' &&
        except !== 'screen_panel' &&
        except !== 'sidebar_modal' &&
        except !== 'composer_voice'
      ) {
        abortControllerRef.current?.abort();
        setIsStreaming(false);
        setStreamingMessageId(null);
        setStreamingStatus('');
      }

      if (
        except === 'voice_mode' ||
        except === 'prezi' ||
        except === 'doc_studio' ||
        except === 'meeting' ||
        except === 'research'
      ) {
        setWatchEnabled(false);
        setWatchStatus('idle');
      }

      if (except !== 'voice_mode') setVoiceModeOpen(false);
      if (except !== 'prezi') setPreziOpen(false);
      if (except !== 'doc_studio') setDocStudioOpen(false);
      if (except !== 'meeting') setMeetingCopilotOpen(false);
      if (except !== 'research') setResearchDossierOpen(false);
      if (except !== 'studio_hub') setStudioHubOpen(false);
      if (except !== 'library') setLibraryOpen(false);
      if (except !== 'canvas') setCanvasOpen(false);
      if (except !== 'screen_panel') setScreenPanelOpen(false);

      if (except !== 'sidebar_modal') {
        sidebarHistoryRef.current = [];
        for (const page of ALL_SIDEBAR_PAGES) {
          if (sidebarPageOpenRef.current[page]) {
            setSidebarPageOpen(page, false);
          }
        }
      }
    },
    [setSidebarPageOpen]
  );

  const openSidebarPage = useCallback(
    (target: SidebarPage) => {
      deactivateCompetingActivities('sidebar_modal');
      const current =
        ALL_SIDEBAR_PAGES.find((p) => sidebarPageOpenRef.current[p]) ?? null;
      if (current && current !== target) {
        const hist = sidebarHistoryRef.current;
        if (hist[hist.length - 1] !== current) {
          sidebarHistoryRef.current = [...hist, current];
        }
      }
      for (const page of ALL_SIDEBAR_PAGES) {
        if (page !== target && sidebarPageOpenRef.current[page]) {
          setSidebarPageOpen(page, false);
        }
      }
      setSidebarPageOpen(target, true);
    },
    [deactivateCompetingActivities, setSidebarPageOpen]
  );

  const closeSidebarPage = useCallback(
    (page: SidebarPage) => {
      sidebarHistoryRef.current = [];
      setSidebarPageOpen(page, false);
    },
    [setSidebarPageOpen]
  );

  const goBackSidebarPage = useCallback(
    (page: SidebarPage) => {
      setSidebarPageOpen(page, false);
      const hist = sidebarHistoryRef.current;
      if (hist.length > 0) {
        const prev = hist[hist.length - 1];
        sidebarHistoryRef.current = hist.slice(0, -1);
        setSidebarPageOpen(prev, true);
      }
    },
    [setSidebarPageOpen]
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );

  const activeMood: ConversationMoodId = activeThread?.mood || defaultMood;
  const activeMoodConfig = useMemo(() => getMoodConfig(activeMood), [activeMood]);

  const dueReminders = useMemo(() => {
    const now = Date.now();
    return reminders
      .filter((r) => r.status !== 'done' && r.dueAtMs <= now + 5 * 60_000)
      .sort((a, b) => a.dueAtMs - b.dueAtMs);
  }, [reminders]);

  const effectiveWorkspaceId = useMemo(() => {
    if (activeThread?.workspaceId) return activeThread.workspaceId;
    return activeWorkspaceId === 'all' ? 'general' : activeWorkspaceId;
  }, [activeThread?.workspaceId, activeWorkspaceId]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === effectiveWorkspaceId) ?? null,
    [workspaces, effectiveWorkspaceId]
  );

  const activeBrandKit = useMemo(
    () => resolveBrandKit(activeWorkspace),
    [activeWorkspace]
  );

  const activePinnedMemoryTexts = useMemo(
    () =>
      memories
        .filter((m) => m.workspaceId === 'all' || m.workspaceId === effectiveWorkspaceId)
        .map((m) => m.fact),
    [memories, effectiveWorkspaceId]
  );

  const userFirstName = useMemo(
    () => user?.displayName?.trim().split(/\s+/)[0] || null,
    [user?.displayName]
  );

  const openWorkspaceTaskCount = useMemo(
    () =>
      workspaceTasks.filter(
        (t) =>
          !t.done &&
          (activeWorkspaceId === 'all' || t.workspaceId === activeWorkspaceId)
      ).length,
    [workspaceTasks, activeWorkspaceId]
  );

  const newChatPrompt = useMemo(
    () =>
      buildNewChatPrompt({
        userFirstName,
        userEmail: user?.email,
        activeMood,
        memories,
        reminders,
        workspaces,
        workspaceTasks,
        activeWorkspaceId,
        threads,
        customInstructions,
        seed: newChatSeq,
      }),
    [
      userFirstName,
      user?.email,
      activeMood,
      memories,
      reminders,
      workspaces,
      workspaceTasks,
      activeWorkspaceId,
      threads,
      customInstructions,
      newChatSeq,
    ]
  );

  const showToast = useCallback((title: string, linkUrl?: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastNotice({ title, linkUrl });
    toastTimerRef.current = window.setTimeout(() => {
      setToastNotice(null);
      toastTimerRef.current = null;
    }, 6500);
  }, []);

  const [userApiKeys, setUserApiKeys] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('onenu_user_api_keys');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  const handleSaveUserApiKey = useCallback((providerId: string, key: string) => {
    setUserApiKeys((prev) => {
      const next = { ...prev, [providerId]: key.trim() };
      try {
        localStorage.setItem('onenu_user_api_keys', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleRemoveUserApiKey = useCallback((providerId: string) => {
    setUserApiKeys((prev) => {
      const next = { ...prev };
      delete next[providerId];
      try {
        localStorage.setItem('onenu_user_api_keys', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const effectiveProviders = useMemo(() => {
    return providers.map((p) => {
      const hasKey = Boolean(
        userApiKeys[p.id] || (p.envVar === 'NVIDIA_API_KEY' && userApiKeys.nvidia)
      );
      return {
        ...p,
        configured: p.configured || hasKey,
        hasUserKey: hasKey && !p.isBuiltIn,
      };
    });
  }, [providers, userApiKeys]);

  const activeProvider = useMemo(
    () =>
      effectiveProviders.find((p) => p.id === selectedProviderId) ??
      effectiveProviders.find((p) => p.configured) ??
      null,
    [effectiveProviders, selectedProviderId]
  );

  const hasAnyByokKey = useMemo(() => hasAnySavedApiKey(userApiKeys), [userApiKeys]);

  const openSettingsSection = useCallback(
    (section: 'api-keys' | 'voice' | 'memory' | null = null) => {
      setSettingsInitialSection(section);
      openSidebarPage('settings');
    },
    [openSidebarPage]
  );

  // Load configured AI providers (boolean availability only — never secrets)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { providers?: ProviderInfo[] } | null) => {
        if (cancelled || !Array.isArray(data?.providers)) return;
        setProviders(data.providers);
        setSelectedProviderId((prev) => {
          const match = data.providers!.find(
            (p) => p.id === prev && (p.configured || Boolean(userApiKeys[p.id]))
          );
          if (match) return prev;
          const fallback =
            data.providers!.find(
              (p) => p.configured || Boolean(userApiKeys[p.id])
            ) ?? data.providers![0];
          return fallback?.id || 'gemini';
        });
      })
      .catch(() => {
        // leave empty cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [userApiKeys]);

  useEffect(() => {
    localStorage.setItem('clearview_provider', selectedProviderId);
  }, [selectedProviderId]);

  useEffect(() => {
    localStorage.setItem('onenu_default_web', String(defaultWebSearch));
  }, [defaultWebSearch]);

  useEffect(() => {
    localStorage.setItem('onenu_enter_send', String(enterToSend));
  }, [enterToSend]);

  useEffect(() => {
    localStorage.setItem('onenu_custom_instructions', customInstructions);
  }, [customInstructions]);

  useEffect(() => {
    localStorage.setItem('onenu_active_workspace', activeWorkspaceId);
  }, [activeWorkspaceId]);

  // Verify Firestore reachability once on boot and sync Google Workspace session state
  useEffect(() => {
    testConnection().catch(() => {
      // handled inside testConnection
    });
    return subscribeWorkspaceConnection((connected) => {
      setWorkspaceConnected(connected);
    });
  }, []);

  // Listen for Firebase Auth state and hydrate cloud profile, threads, workspaces, memories, and device handoffs
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      handoffUnsubRef.current?.();
      handoffUnsubRef.current = null;

      if (!nextUser) {
        cloudReadyRef.current = false;
        setUser(null);
        setWorkspaces([]);
        setMemories([]);
        setHandoffs([]);
        setIsCheckingAuth(false);
        return;
      }

      setUser(nextUser);
      setAuthNotice(null);
      setIsCheckingAuth(false);
      setSyncStatus('syncing');

      try {
        const localDefaults = {
          customInstructions: localStorage.getItem('onenu_custom_instructions') || '',
          defaultWebSearch: localStorage.getItem('onenu_default_web') !== 'false',
          enterToSend: localStorage.getItem('onenu_enter_send') !== 'false',
          selectedProviderId: localStorage.getItem('clearview_provider') || 'gemini',
        };
        const prefs = await ensureUserProfile(nextUser, localDefaults);
        if (!active) return;

        setCustomInstructions(prefs.customInstructions);
        setDefaultWebSearch(prefs.defaultWebSearch);
        setWebSearch(prefs.defaultWebSearch);
        setEnterToSend(prefs.enterToSend);
        setSelectedProviderId(prefs.selectedProviderId);
        cloudReadyRef.current = true;

        const [
          cloudThreads,
          cloudWorkspaces,
          cloudMemories,
          cloudStudioItems,
          cloudReminders,
          cloudTasks,
        ] = await Promise.all([
          loadCloudThreads(nextUser.uid),
          loadCloudWorkspaces(nextUser.uid),
          loadCloudMemories(nextUser.uid),
          loadCloudStudioItems(nextUser.uid).catch(() => [] as StudioHistoryItem[]),
          loadCloudReminders(nextUser.uid).catch(() => [] as ReminderItem[]),
          loadCloudWorkspaceTasks(nextUser.uid).catch(() => [] as WorkspaceTask[]),
        ]);
        if (!active) return;

        setWorkspaces(cloudWorkspaces);
        setMemories(cloudMemories);
        setStudioHistory((prev) => {
          const merged = mergeStudioHistories(prev, cloudStudioItems);
          saveLocalStudioHistory(merged);
          return merged;
        });
        setReminders((prev) => {
          const merged = mergeReminders(prev, cloudReminders);
          saveLocalReminders(merged);
          return merged;
        });
        setWorkspaceTasks((prev) => {
          const merged = mergeWorkspaceTasks(prev, cloudTasks);
          saveLocalWorkspaceTasks(merged);
          return merged;
        });
        if (cloudThreads.length > 0) {
          setThreads((prev) => {
            const byId = new Map(cloudThreads.map((t) => [t.id, t]));
            const localUnsynced = prev.filter((t) => !byId.has(t.id));
            return [...localUnsynced, ...cloudThreads].sort(
              (a, b) => b.updatedAt - a.updatedAt
            );
          });
        }

        handoffUnsubRef.current = subscribeCloudHandoffs(nextUser.uid, (items) => {
          if (active) setHandoffs(items);
        });

        setSyncStatus('synced');
      } catch {
        if (!active) return;
        setSyncStatus('error');
      }
    });

    return () => {
      active = false;
      unsubscribe();
      handoffUnsubRef.current?.();
      handoffUnsubRef.current = null;
      if (prefsSaveTimerRef.current !== null) {
        window.clearTimeout(prefsSaveTimerRef.current);
      }
    };
  }, []);

  // Debounced cloud sync of user preferences after hydration completes
  useEffect(() => {
    if (!user || !cloudReadyRef.current) return;
    if (prefsSaveTimerRef.current !== null) {
      window.clearTimeout(prefsSaveTimerRef.current);
    }
    prefsSaveTimerRef.current = window.setTimeout(() => {
      setSyncStatus('syncing');
      saveCloudPreferences(user, {
        customInstructions,
        defaultWebSearch,
        enterToSend,
        selectedProviderId,
      })
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }, 1200);

    return () => {
      if (prefsSaveTimerRef.current !== null) {
        window.clearTimeout(prefsSaveTimerRef.current);
      }
    };
  }, [user, customInstructions, defaultWebSearch, enterToSend, selectedProviderId]);

  // Load saved AI files from IndexedDB
  useEffect(() => {
    let cancelled = false;
    getAllSavedFiles().then((items) => {
      if (!cancelled) setSavedFiles(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const enabledSavedFiles = useMemo(
    () => savedFiles.filter((f) => f.enabled),
    [savedFiles]
  );

  // Sync dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('clearview_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('clearview_theme', 'light');
    }
  }, [isDark]);

  // Persist threads locally
  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  // Persist Studio History locally
  useEffect(() => {
    saveLocalStudioHistory(studioHistory);
  }, [studioHistory]);

  // Persist Reminders locally
  useEffect(() => {
    saveLocalReminders(reminders);
  }, [reminders]);

  // Persist Project Tasks locally
  useEffect(() => {
    saveLocalWorkspaceTasks(workspaceTasks);
  }, [workspaceTasks]);

  // Keep always-mounted hidden video attached to the active screen stream
  // so auto-capture works even if the side panel is collapsed.
  useEffect(() => {
    const video = hiddenVideoRef.current;
    if (!video) return;
    if (screenStream) {
      video.srcObject = screenStream;
      video.play().catch(() => {
        // ignore autoplay warning
      });
    } else {
      video.srcObject = null;
    }
  }, [screenStream]);

  // Clean up media stream, speech, and abort controller on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore teardown errors
        }
      }
      stopGeminiSpeech();
      screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Auto-resize textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [activeThread?.messages.length, streamingStatus, isStreaming]);

  // Escape closes image preview lightbox
  useEffect(() => {
    if (!previewImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewImage]);

  // Close composer "+" tools popover on outside click or Escape
  useEffect(() => {
    if (!composerMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (composerMenuRef.current && !composerMenuRef.current.contains(e.target as Node)) {
        setComposerMenuOpen(false);
        setToneSubmenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setComposerMenuOpen(false);
        setToneSubmenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [composerMenuOpen]);

  const stopScreenShare = useCallback(() => {
    setWatchEnabled(false);
    setWatchStatus('idle');
    lastWatchSigRef.current = null;
    setScreenStream((prev) => {
      if (prev) {
        prev.getTracks().forEach((track) => track.stop());
      }
      return null;
    });
  }, []);

  const startScreenShare = useCallback(async () => {
    deactivateCompetingActivities('screen_panel');
    setScreenError(null);
    setScreenPanelOpen(true);

    if (!canShareLive) {
      setScreenError(
        'This browser does not support live screen sharing. Upload a screenshot or use your camera below instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 10, max: 15 },
        },
        audio: false,
      });

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          setScreenStream((current) => (current === stream ? null : current));
        });
      }

      setScreenStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return stream;
      });
    } catch (err) {
      const e = err as { name?: string };
      if (e?.name === 'NotAllowedError') {
        setScreenError(
          'Screen sharing was canceled or blocked. You can try again, or upload a screenshot instead.'
        );
      } else {
        setScreenError(
          'Could not start live screen sharing in this browser window. Upload a screenshot or use your camera instead.'
        );
      }
    }
  }, [canShareLive]);

  const pushRecentCapture = useCallback((img: ChatImage) => {
    setRecentCaptures((prev) => [img, ...prev.filter((i) => i.id !== img.id)].slice(0, 4));
  }, []);

  const captureCurrentScreen = useCallback((): ChatImage | null => {
    const video = hiddenVideoRef.current;
    if (!video || !screenStream) return null;
    const frame = captureVideoFrame(video);
    if (frame) {
      pushRecentCapture(frame);
    }
    return frame;
  }, [screenStream, pushRecentCapture]);

  const handleCaptureToComposer = useCallback(() => {
    setScreenError(null);
    const frame = captureCurrentScreen();
    if (!frame) {
      setScreenError('Wait a moment for the screen video feed to appear, then try again.');
      return;
    }
    setAttachments((prev) => [...prev.slice(-3), frame]);
    textareaRef.current?.focus();
  }, [captureCurrentScreen]);

  const handleImageFiles = useCallback(
    async (files: FileList | File[], source: ChatImage['source']) => {
      setComposerError(null);
      const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (list.length === 0) {
        setComposerError('Please select a valid image file (PNG, JPEG, or WebP).');
        return;
      }

      try {
        const processed = await Promise.all(
          list.slice(0, 4).map((file) => fileToChatImage(file, source))
        );
        setAttachments((prev) => [...prev, ...processed].slice(-4));
        processed.forEach(pushRecentCapture);
        textareaRef.current?.focus();
      } catch (err) {
        setComposerError(
          err instanceof Error ? err.message : 'Unable to process that image.'
        );
      }
    },
    [pushRecentCapture]
  );

  const handleNewChat = useCallback(() => {
    deactivateCompetingActivities();
    setActiveThreadId(null);
    setNewChatSeq((prev) => prev + 1 + Math.floor(Math.random() * 7));
    setPlaceholderIdx(pickWeightedPlaceholder());
    pendingVoiceReplyRef.current = false;
    setDraft('');
    setAttachments([]);
    setComposerError(null);
    textareaRef.current?.focus();
  }, [deactivateCompetingActivities]);

  const handleTogglePinThread = useCallback((id: string) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t))
    );
  }, []);

  const handleRenameThread = useCallback((id: string, title: string) => {
    const cleaned = title.trim().slice(0, 80);
    if (!cleaned) return;
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, title: cleaned } : t))
    );
  }, []);

  const handleDeleteThread = useCallback(
    (id: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeThreadId === id) {
          setActiveThreadId(next[0]?.id ?? null);
        }
        return next;
      });
      if (user && cloudReadyRef.current) {
        setSyncStatus('syncing');
        deleteCloudThread(user.uid, id)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
    },
    [activeThreadId, user]
  );

  const handleClearAllChats = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setStreamingMessageId(null);
    setStreamingStatus('');
    setThreads([]);
    setActiveThreadId(null);
    if (user && cloudReadyRef.current) {
      setSyncStatus('syncing');
      clearAllCloudThreads(user.uid)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
  }, [user]);

  const handleSignIn = useCallback(async () => {
    setAuthNotice(null);
    setIsSigningIn(true);
    try {
      await googleSignIn();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('Sign-in was canceled. Click below whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice('Your browser blocked the sign-in window. Please allow pop-ups and try again.');
      } else {
        setAuthNotice('Unable to sign in right now. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    abortControllerRef.current?.abort();
    recognitionRef.current?.stop();
    stopGeminiSpeech();
    handoffUnsubRef.current?.();
    handoffUnsubRef.current = null;
    stopScreenShare();
    setVoiceModeOpen(false);
    sidebarHistoryRef.current = [];
    setAboutOpen(false);
    setSettingsOpen(false);
    setSettingsInitialSection(null);
    setFilesOpen(false);
    setMemoryOpen(false);
    setWorkspaceHubOpen(false);
    setPluginsOpen(false);
    setRemindersOpen(false);
    setTasksOpen(false);
    setBriefingOpen(false);
    setPendingWsAction(null);
    setCanvasOpen(false);
    setScreenPanelOpen(false);
    setIsStreaming(false);
    setStreamingMessageId(null);
    setStreamingStatus('');
    cloudReadyRef.current = false;
    try {
      await signOutUser();
    } catch {
      // ignore sign-out network edge cases
    }
  }, [stopScreenShare]);

  const handleExportChats = useCallback(() => {
    const clean = threads.map((t) => ({
      id: t.id,
      title: t.title,
      createdAt: new Date(t.createdAt).toISOString(),
      messages: t.messages.map((m) => ({
        role: m.role,
        text: m.text,
        sources: m.sources,
        createdAt: new Date(m.createdAt).toISOString(),
      })),
    }));
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `onenu-chats-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [threads]);

  const handleUploadLibraryFiles = useCallback(async (fileList: FileList | File[]) => {
    setFileUploadError(null);
    const items = Array.from(fileList);
    if (items.length === 0) return;
    setIsUploadingFiles(true);
    try {
      const added: SavedFile[] = [];
      for (const file of items) {
        const processed = await processUploadedFile(file);
        await putSavedFile(processed);
        added.push(processed);
      }
      setSavedFiles((prev) => [...added, ...prev]);
    } catch (err) {
      setFileUploadError(
        err instanceof Error ? err.message : 'Unable to save one or more files.'
      );
    } finally {
      setIsUploadingFiles(false);
    }
  }, []);

  const handleToggleSavedFile = useCallback((id: string) => {
    setSavedFiles((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f));
      const updated = next.find((f) => f.id === id);
      if (updated) {
        putSavedFile(updated).catch(() => {
          // ignore persistence error
        });
      }
      return next;
    });
  }, []);

  const handleDeleteSavedFile = useCallback((id: string) => {
    setSavedFiles((prev) => prev.filter((f) => f.id !== id));
    deleteSavedFile(id).catch(() => {
      // ignore persistence error
    });
  }, []);

  const handleAddMemory = useCallback(
    (fact: string, workspaceId: string) => {
      const trimmed = fact.trim().slice(0, 400);
      if (!trimmed) return;
      const item: PinnedMemory = {
        id: makeId(),
        fact: trimmed,
        workspaceId: workspaceId || 'all',
        createdAt: Date.now(),
      };
      setMemories((prev) => [item, ...prev]);
      if (user && cloudReadyRef.current) {
        addCloudMemory(user.uid, item).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setStreamingMessageId(null);
    setStreamingStatus('');
  }, []);

  const sendMessage = useCallback(
    async (overrideText?: string, overrideImages?: ChatImage[]) => {
      if (isStreaming) return;
      setComposerError(null);

      const textToSend = (overrideText ?? draft).trim();
      let imagesToSend = overrideImages ? [...overrideImages] : [...attachments];

      // Auto-grab a live screen frame if sharing and no explicit frame is attached yet
      if (
        screenStream &&
        autoCapture &&
        !overrideImages &&
        imagesToSend.length === 0
      ) {
        const frame = captureCurrentScreen();
        if (frame) {
          imagesToSend = [frame];
        }
      }

      const shouldAutoSpeakReply =
        overrideText === undefined && pendingVoiceReplyRef.current && !voiceModeOpen;
      if (shouldAutoSpeakReply) {
        unlockGeminiAudio();
      }

      if (!textToSend && imagesToSend.length === 0) return;

      if (overrideText === undefined) {
        pendingVoiceReplyRef.current = false;
      }
      composerDictationCancelledRef.current = true;
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore stop errors
        }
      }
      setIsListening(false);
      stopGeminiSpeech();
      setLoadingSpeechMessageId(null);
      setSpeakingMessageId(null);

      if (textToSend) {
        updateQuietMemoryFromMessage(textToSend);
      }

      const now = Date.now();
      const userMessage: ChatMessage = {
        id: makeId(),
        role: 'user',
        text: textToSend,
        images: imagesToSend.length > 0 ? imagesToSend : undefined,
        createdAt: now,
      };

      const assistantId = makeId();
      const effectiveWeb = webSearch && (activeProvider ? activeProvider.supportsWeb : true);
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        usedWeb: effectiveWeb,
        providerId: selectedProviderId,
        createdAt: now,
      };

      let threadId = activeThreadId;
      let threadTitle = 'New chat';
      let threadWorkspaceId = activeWorkspaceId === 'all' ? 'general' : activeWorkspaceId;
      let isNewThread = false;
      let conversationForApi: ChatMessage[] = [];

      if (threadId) {
        const existing = threads.find((t) => t.id === threadId);
        const existingTitle = existing?.title?.trim() || '';
        const shouldUpgradeTitle =
          (!existingTitle ||
            existingTitle === 'New chat' ||
            existingTitle === 'Screen analysis' ||
            isGenericGreetingText(existingTitle)) &&
          (!isGenericGreetingText(textToSend) || imagesToSend.length > 0);
        threadTitle = shouldUpgradeTitle
          ? deriveThreadTitle(textToSend, imagesToSend.length > 0)
          : existingTitle || deriveThreadTitle(textToSend, imagesToSend.length > 0);
        threadWorkspaceId = existing?.workspaceId || threadWorkspaceId;
        conversationForApi = [...(existing?.messages ?? []), userMessage];
        setThreads((prev) =>
          prev
            .map((t) =>
              t.id === threadId
                ? {
                    ...t,
                    title: threadTitle,
                    messages: [...t.messages, userMessage, assistantPlaceholder],
                    updatedAt: now,
                  }
                : t
            )
            .sort((a, b) => b.updatedAt - a.updatedAt)
        );
      } else {
        threadId = makeId();
        isNewThread = true;
        threadTitle = deriveThreadTitle(textToSend, imagesToSend.length > 0);
        conversationForApi = [userMessage];
        const newThread: ChatThread = {
          id: threadId,
          title: threadTitle,
          workspaceId: threadWorkspaceId,
          mood: activeMood,
          messages: [userMessage, assistantPlaceholder],
          createdAt: now,
          updatedAt: now,
        };
        setActiveThreadId(threadId);
        setThreads((prev) => [newThread, ...prev]);
      }

      if (overrideText === undefined) setDraft('');
      if (overrideImages === undefined) setAttachments([]);

      setIsStreaming(true);
      setStreamingMessageId(assistantId);
      setStreamingStatus(
        imagesToSend.length > 0 ? 'Reading screen' : webSearch ? 'Thinking' : 'Writing'
      );

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const targetThreadId = threadId;
      let accumulatedAssistantText = '';
      let finalUsedWeb = effectiveWeb;

      const threadWorkspace = workspaces.find((w) => w.id === threadWorkspaceId) ?? null;
      const scopedMemories = memories
        .filter((m) => m.workspaceId === 'all' || m.workspaceId === threadWorkspaceId)
        .map((m) => m.fact);

      const updateAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? {
                  ...t,
                  updatedAt: Date.now(),
                  messages: t.messages.map((m) => (m.id === assistantId ? updater(m) : m)),
                }
              : t
          )
        );
      };

      const isMetaImageQuestion =
        /^(?:can|could|do|are|will|would|how\s+do)\s+(?:you|onenu)\s+(?:generate|create|make|draw|produce)\s+(?:an?\s+|any\s+)?images?\b/i.test(
          textToSend
        ) && !/\b(of|showing|depicting|with|featuring|for|in)\b/i.test(textToSend);

      const isCodingOrUiRequest =
        /\b(component|uploader|gallery|picker|tag|element|html|css|react|code|api|slider|carousel|cropper|editor|function|class|script|endpoint|svg\s+code|base64|regex|database|sql)\b/i.test(
          textToSend
        );

      const explicitImageNounMatch =
        /\b(?:generate|create|draw|paint|sketch|render|illustrate|make|design|produce|show\s+me)\s+(?:me\s+|us\s+)?(?:an?\s+|some\s+|the\s+)?((?:new\s+|cool\s+|nice\s+|realistic\s+|modern\s+|minimalist\s+|cinematic\s+|beautiful\s+|cute\s+|epic\s+)?(?:image|picture|photo|photograph|illustration|artwork|painting|drawing|wallpaper|poster|logo|icon|portrait|graphic|flyer|banner|thumbnail|avatar|visual))\b(?:\s+(?:of|showing|depicting|featuring|for|with|about|in|:))?\s*(.+)?$/i.exec(
          textToSend
        );

      const directDrawVerbMatch =
        /^(?:(?:hey|hi|hello|yo|ok|okay|please|onenu)[,!\s]+)*(?:(?:can|could|would)\s+you\s+|i\s+want\s+you\s+to\s+|help\s+me\s+)?(draw|paint|sketch|illustrate)\s+(?:me\s+|us\s+)?(.{3,})$/i.exec(
          textToSend
        );

      const rawSubject = explicitImageNounMatch
        ? (explicitImageNounMatch[2] || '').trim()
        : directDrawVerbMatch
          ? (directDrawVerbMatch[2] || '').trim()
          : '';
      const matchedNoun = explicitImageNounMatch
        ? (explicitImageNounMatch[1] || '').trim()
        : '';

      const isImageGenRequest =
        imagesToSend.length === 0 &&
        !isMetaImageQuestion &&
        !isCodingOrUiRequest &&
        Boolean(explicitImageNounMatch || directDrawVerbMatch) &&
        rawSubject.replace(/[?.!]+$/g, '').trim().length >= 2;

      if (isImageGenRequest) {
        setStreamingStatus('Creating your image…');
        try {
          const aspectRatio = /\b(landscape|wide|banner|wallpaper|16:9|youtube|presentation|slide)\b/i.test(
            textToSend
          )
            ? '16:9'
            : /\b(portrait|vertical|phone|story|reel|9:16|poster|flyer)\b/i.test(textToSend)
              ? '9:16'
              : '1:1';
          const cleanSubject = rawSubject
            .replace(/^(?:of|showing|depicting|featuring|for|with|about|:)\s+/i, '')
            .replace(/[?.!]+$/g, '')
            .trim();
          const imgPrompt =
            matchedNoun && !/^(?:image|picture|visual)$/i.test(matchedNoun)
              ? `${matchedNoun} of ${cleanSubject}`
              : cleanSubject || textToSend;

          const imgResp = await fetch('/api/studio/generate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: imgPrompt,
              aspectRatio,
              userApiKeys,
            }),
            signal: controller.signal,
          });
          const imgData = (await imgResp.json().catch(() => ({}))) as {
            imageUrl?: string;
            data?: string;
            mimeType?: string;
            prompt?: string;
            error?: string;
          };
          if (!imgResp.ok || !imgData.imageUrl) {
            throw new Error(
              imgData.error ||
                'I could not generate that image right now. Please try again in a moment.'
            );
          }

          const generatedImage: ChatImage = {
            id: makeId(),
            mimeType: imgData.mimeType || 'image/png',
            data: imgData.data || '',
            previewUrl: imgData.imageUrl,
            label: (imgData.prompt || imgPrompt).slice(0, 80),
            source: 'generated',
            capturedAt: Date.now(),
          };
          const generatedReplyText = `Here is your image for "${(imgData.prompt || imgPrompt).slice(0, 120)}". Tap it to view full size or hit Save to download.`;
          updateAssistant((msg) => ({
            ...msg,
            text: generatedReplyText,
            images: [generatedImage],
            usedWeb: false,
          }));
          if (shouldAutoSpeakReply && !controller.signal.aborted) {
            const selectedPersona = getVoicePersona(voicePersonaId);
            setLoadingSpeechMessageId(assistantId);
            setSpeakingMessageId(null);
            void playGeminiSpeech({
              text: stripMarkdownForSpeech(generatedReplyText),
              personaId: selectedPersona.id,
              voice: selectedPersona.geminiVoice || getSavedGeminiVoice(),
              style: selectedPersona.speechStyle,
              onLoading: () => {
                setLoadingSpeechMessageId(assistantId);
                setSpeakingMessageId(null);
              },
              onStart: () => {
                setLoadingSpeechMessageId(null);
                setSpeakingMessageId(assistantId);
              },
              onEnd: () => {
                setLoadingSpeechMessageId(null);
                setSpeakingMessageId(null);
              },
              onError: () => {
                setLoadingSpeechMessageId(null);
                setSpeakingMessageId(null);
              },
            });
          }
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') {
            return;
          }
          const message =
            err instanceof Error
              ? err.message
              : 'Unable to create that image right now. Please try again.';
          updateAssistant((msg) => ({ ...msg, error: message }));
        } finally {
          setIsStreaming(false);
          setStreamingMessageId(null);
          setStreamingStatus('');
          abortControllerRef.current = null;
        }
        return;
      }

      try {
        const payload = {
          messages: conversationForApi
            .filter((m) => m.role === 'user' || m.role === 'assistant')
            .map((m) => ({
              role: m.role,
              text: m.text,
              images: m.images
                ?.filter((img) => Boolean(img.data))
                .map((img) => ({
                  mimeType: img.mimeType,
                  data: img.data,
                  label: img.label,
                })),
            })),
          webSearch,
          mood: activeMood,
          providerId: selectedProviderId,
          userApiKeys,
          customInstructions:
            isNewThread && newChatPrompt.focusSubject
              ? [
                  customInstructions,
                  `Context for this first turn: When opening this new chat, you greeted the user with "${newChatPrompt.headline}". If they say yes or agree without naming the topic, they want to focus on "${newChatPrompt.focusSubject}".`,
                ]
                  .filter(Boolean)
                  .join('\n\n')
              : customInstructions,
          workspaceName: threadWorkspace?.name,
          workspaceInstructions: (() => {
            const openTasks = workspaceTasks
              .filter((t) => !t.done && t.workspaceId === threadWorkspaceId)
              .slice(0, 8)
              .map((t) => `- ${t.title}`);
            const parts = [threadWorkspace?.instructions?.trim() || ''];
            if (openTasks.length > 0) {
              parts.push(`Open tasks in this workspace:\n${openTasks.join('\n')}`);
            }
            return parts.filter(Boolean).join('\n\n') || undefined;
          })(),
          pinnedMemories: scopedMemories,
          quietMemoryProfile: buildQuietMemoryContext() || undefined,
          files: enabledSavedFiles.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            kind: f.kind,
            textContent: f.textContent,
            data: f.data,
          })),
          userTime: new Date().toLocaleString(undefined, {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        const idToken = auth.currentUser
          ? await Promise.race([
              auth.currentUser.getIdToken().catch(() => null),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
            ])
          : null;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (idToken) {
          headers.Authorization = `Bearer ${idToken}`;
        }

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errMsg = 'Could not complete that request. Please try again.';
          try {
            const errJson = await response.json();
            if (typeof errJson?.error === 'string') errMsg = errJson.error;
          } catch {
            // fallback message
          }
          throw new Error(errMsg);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('Streaming is not supported in this browser.');
        }

        const decoder = new TextDecoder();
        let buffer = '';

        // Crisp real-time word-burst reveal so replies appear live without falling behind the stream
        let pendingReveal = '';
        let readerFinished = false;
        let resolveRevealDrain: (() => void) | null = null;
        const revealDrained = new Promise<void>((resolve) => {
          resolveRevealDrain = resolve;
        });

        const revealTimer = window.setInterval(() => {
          if (controller.signal.aborted) {
            window.clearInterval(revealTimer);
            resolveRevealDrain?.();
            return;
          }
          if (pendingReveal.length > 0) {
            const backlog = pendingReveal.length;
            let step = readerFinished
              ? Math.max(24, Math.ceil(backlog / 3))
              : backlog > 240
                ? Math.ceil(backlog / 4)
                : backlog > 90
                  ? 22
                  : backlog > 28
                    ? 14
                    : 10;
            if (backlog > step + 2 && backlog < 220) {
              const spaceIdx = pendingReveal.indexOf(' ', step);
              if (spaceIdx !== -1 && spaceIdx <= step + 10) {
                step = spaceIdx + 1;
              }
            }
            const nextSlice = pendingReveal.slice(0, step);
            pendingReveal = pendingReveal.slice(step);
            updateAssistant((msg) => ({ ...msg, text: msg.text + nextSlice }));
          } else if (readerFinished) {
            window.clearInterval(revealTimer);
            resolveRevealDrain?.();
          }
        }, 24);

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split('\n\n');
            buffer = parts.pop() || '';

            for (const part of parts) {
              const line = part
                .split('\n')
                .find((l) => l.startsWith('data:'));
              if (!line) continue;

              const raw = line.slice(5).trim();
              if (!raw) continue;

              let evt: {
                type?: string;
                text?: string;
                message?: string;
                sources?: GroundingSource[];
              };
              try {
                evt = JSON.parse(raw);
              } catch {
                continue;
              }

              if (evt.type === 'status' && evt.text) {
                setStreamingStatus(evt.text);
              } else if (evt.type === 'token' && evt.text) {
                accumulatedAssistantText += evt.text;
                pendingReveal += evt.text;
              } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
                finalUsedWeb = true;
                updateAssistant((msg) => ({
                  ...msg,
                  sources: evt.sources,
                  usedWeb: true,
                }));
              } else if (evt.type === 'error' && evt.message) {
                updateAssistant((msg) => ({ ...msg, error: evt.message }));
              }
            }
          }
          readerFinished = true;
          await revealDrained;
        } finally {
          readerFinished = true;
          window.clearInterval(revealTimer);
        }

        if (
          shouldAutoSpeakReply &&
          !controller.signal.aborted &&
          accumulatedAssistantText.trim()
        ) {
          const cleanSpoken = stripMarkdownForSpeech(accumulatedAssistantText);
          if (cleanSpoken) {
            const selectedPersona = getVoicePersona(voicePersonaId);
            setLoadingSpeechMessageId(assistantId);
            setSpeakingMessageId(null);
            void playGeminiSpeech({
              text: cleanSpoken,
              personaId: selectedPersona.id,
              voice: selectedPersona.geminiVoice || getSavedGeminiVoice(),
              style: selectedPersona.speechStyle,
              onLoading: () => {
                setLoadingSpeechMessageId(assistantId);
                setSpeakingMessageId(null);
              },
              onStart: () => {
                setLoadingSpeechMessageId(null);
                setSpeakingMessageId(assistantId);
              },
              onEnd: () => {
                setLoadingSpeechMessageId(null);
                setSpeakingMessageId(null);
              },
              onError: (msg) => {
                setLoadingSpeechMessageId(null);
                setSpeakingMessageId(null);
                if (msg) showToast(msg);
              },
            });
          }
        }

        if (user && cloudReadyRef.current && accumulatedAssistantText.trim()) {
          setSyncStatus('syncing');
          saveCloudTurn(
            user.uid,
            targetThreadId,
            threadTitle,
            threadWorkspaceId,
            isNewThread,
            userMessage,
            {
              ...assistantPlaceholder,
              text: accumulatedAssistantText,
              usedWeb: finalUsedWeb,
            },
            activeMood
          )
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('error'));
        }

        // Automatically learn key projects, goals, deadlines, and preferences from the user's message
        if (accumulatedAssistantText.trim() && textToSend) {
          const learned = extractImplicitMemories(
            textToSend,
            memories.map((m) => m.fact)
          );
          if (learned.length > 0) {
            learned.forEach((fact) => handleAddMemory(fact, threadWorkspaceId));
            showToast(
              learned.length === 1
                ? `Learned & saved to Memory: "${learned[0]}"`
                : `Learned & saved ${learned.length} details to Memory`
            );
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach the server. Please check your connection and try again.';
        updateAssistant((msg) => ({ ...msg, error: message }));
      } finally {
        setIsStreaming(false);
        setStreamingMessageId(null);
        setStreamingStatus('');
        abortControllerRef.current = null;
      }
    },
    [
      isStreaming,
      draft,
      attachments,
      screenStream,
      autoCapture,
      captureCurrentScreen,
      webSearch,
      selectedProviderId,
      customInstructions,
      activeProvider,
      enabledSavedFiles,
      activeThreadId,
      activeWorkspaceId,
      activeMood,
      workspaces,
      workspaceTasks,
      memories,
      threads,
      newChatPrompt.focusSubject,
      newChatPrompt.headline,
      user,
      userApiKeys,
      voiceModeOpen,
      voicePersonaId,
      showToast,
      handleAddMemory,
    ]
  );

  const handleRecordVoiceTurn = useCallback(
    (userText: string, assistantText: string, capturedImage?: ChatImage) => {
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        text: userText,
        images: capturedImage ? [capturedImage] : undefined,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: makeId(),
        role: 'assistant',
        text: assistantText,
        usedWeb: webSearch && (activeProvider ? activeProvider.supportsWeb : true),
        providerId: selectedProviderId,
        createdAt: now + 1,
      };

      let targetThreadId = activeThreadId;
      let targetTitle = 'New chat';
      let targetWorkspaceId = activeWorkspaceId === 'all' ? 'general' : activeWorkspaceId;
      let isNewThread = false;

      if (targetThreadId) {
        const existing = threads.find((t) => t.id === targetThreadId);
        const existingTitle = existing?.title?.trim() || '';
        const shouldUpgradeTitle =
          (!existingTitle ||
            existingTitle === 'New chat' ||
            existingTitle === 'Screen analysis' ||
            isGenericGreetingText(existingTitle)) &&
          !isGenericGreetingText(userText);
        targetTitle = shouldUpgradeTitle
          ? deriveThreadTitle(userText, false)
          : existingTitle || deriveThreadTitle(userText, false);
        targetWorkspaceId = existing?.workspaceId || targetWorkspaceId;
        setThreads((prev) =>
          prev
            .map((t) =>
              t.id === targetThreadId
                ? {
                    ...t,
                    title: targetTitle,
                    messages: [...t.messages, userMsg, assistantMsg],
                    updatedAt: now + 1,
                  }
                : t
            )
            .sort((a, b) => b.updatedAt - a.updatedAt)
        );
      } else {
        targetThreadId = makeId();
        isNewThread = true;
        targetTitle = deriveThreadTitle(userText, false);
        const newThread: ChatThread = {
          id: targetThreadId,
          title: targetTitle,
          workspaceId: targetWorkspaceId,
          messages: [userMsg, assistantMsg],
          createdAt: now,
          updatedAt: now + 1,
        };
        setActiveThreadId(targetThreadId);
        setThreads((prev) => [newThread, ...prev]);
      }

      if (user && cloudReadyRef.current && assistantText.trim()) {
        setSyncStatus('syncing');
        saveCloudTurn(
          user.uid,
          targetThreadId,
          targetTitle,
          targetWorkspaceId,
          isNewThread,
          userMsg,
          assistantMsg
        )
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
    },
    [
      activeProvider,
      activeThreadId,
      activeWorkspaceId,
      selectedProviderId,
      threads,
      user,
      webSearch,
    ]
  );

  // Proactive Screen Watcher (only triggers Gemini when downsampled frame visually changed)
  useEffect(() => {
    if (!screenStream || !watchEnabled || !watchRule.trim()) {
      setWatchStatus('idle');
      return;
    }

    lastWatchSigRef.current = null;
    setWatchStatus('watching');
    let cancelled = false;
    let activeController: AbortController | null = null;

    const tick = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const video = hiddenVideoRef.current;
      if (!video) return;
      const sig = computeVideoSignature(video);
      if (!sig || !hasVisualChange(lastWatchSigRef.current, sig)) {
        return;
      }
      lastWatchSigRef.current = sig;

      const frame = captureVideoFrame(video);
      if (!frame) return;

      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      setWatchStatus('checking');
      try {
        const res = await fetch('/api/watch-screen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            rule: watchRule.trim(),
            image: { mimeType: frame.mimeType, data: frame.data, label: frame.label },
            recentAlerts: recentWatchAlertsRef.current.slice(-4),
            userApiKeys,
          }),
        });
        if (!res.ok) {
          if (!cancelled) setWatchStatus(res.status === 429 ? 'paused' : 'watching');
          return;
        }
        const data = (await res.json()) as {
          triggered?: boolean;
          title?: string;
          summary?: string;
        };
        if (cancelled) return;
        setWatchStatus('watching');

        if (data.triggered && (data.title || data.summary)) {
          const title = (data.title || 'Screen alert').trim();
          const summary = (data.summary || 'Your screen watch condition was detected.').trim();
          const key = `${title}::${summary.slice(0, 60)}`;
          if (!recentWatchAlertsRef.current.includes(key)) {
            recentWatchAlertsRef.current = [...recentWatchAlertsRef.current.slice(-4), key];
            setLastWatchAlert({ title, summary, at: Date.now() });
            showToast(`${title} — ${summary}`);

            if (activeThreadId) {
              const alertMsg: ChatMessage = {
                id: makeId(),
                role: 'assistant',
                text: `**Screen Watch Alert: ${title}**\n\n${summary}`,
                createdAt: Date.now(),
              };
              setThreads((prev) =>
                prev.map((t) =>
                  t.id === activeThreadId
                    ? { ...t, messages: [...t.messages, alertMsg], updatedAt: Date.now() }
                    : t
                )
              );
            }
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || cancelled) return;
        setWatchStatus('watching');
      }
    };

    const intervalId = window.setInterval(tick, 15_000);
    return () => {
      cancelled = true;
      activeController?.abort();
      window.clearInterval(intervalId);
    };
  }, [screenStream, watchEnabled, watchRule, activeThreadId, showToast, userApiKeys]);

  // Workspace, Memory, Canvas, Checklist & Device Handoff handlers
  const handleSelectWorkspace = useCallback(
    (id: string) => {
      setActiveWorkspaceId(id);
      if (id !== 'all') {
        const currentMatches =
          activeThread &&
          (id === 'general'
            ? !activeThread.workspaceId || activeThread.workspaceId === 'general'
            : activeThread.workspaceId === id);
        if (!currentMatches) {
          const firstMatch = threads.find((t) =>
            id === 'general' ? !t.workspaceId || t.workspaceId === 'general' : t.workspaceId === id
          );
          setActiveThreadId(firstMatch?.id ?? null);
        }
      }
    },
    [activeThread, threads]
  );

  const handleCreateWorkspace = useCallback(
    (
      name: string,
      instructions: string,
      brand?: {
        brandPrimary: string;
        brandAccent: string;
        brandFont: BrandFontPairing;
        brandTagline: string;
        logoDataUrl?: string;
      }
    ) => {
      const now = Date.now();
      const id = makeId();
      if (brand?.logoDataUrl) {
        saveWorkspaceLogo(id, brand.logoDataUrl);
      }
      const ws: Workspace = {
        id,
        name: name.trim().slice(0, 48),
        instructions: instructions.slice(0, 2000),
        brandPrimary: brand?.brandPrimary,
        brandAccent: brand?.brandAccent,
        brandFont: brand?.brandFont,
        brandTagline: brand?.brandTagline,
        createdAt: now,
        updatedAt: now,
      };
      setWorkspaces((prev) => [...prev, ws]);
      setActiveWorkspaceId(ws.id);
      setActiveThreadId(null);
      if (user && cloudReadyRef.current) {
        saveCloudWorkspace(user.uid, ws, true).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleUpdateWorkspace = useCallback(
    (
      id: string,
      name: string,
      instructions: string,
      brand?: {
        brandPrimary: string;
        brandAccent: string;
        brandFont: BrandFontPairing;
        brandTagline: string;
        logoDataUrl?: string;
      }
    ) => {
      const next = {
        id,
        name: name.trim().slice(0, 48),
        instructions: instructions.slice(0, 2000),
        brandPrimary: brand?.brandPrimary,
        brandAccent: brand?.brandAccent,
        brandFont: brand?.brandFont,
        brandTagline: brand?.brandTagline,
      };
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, ...next, updatedAt: Date.now() } : w))
      );
      if (user && cloudReadyRef.current) {
        saveCloudWorkspace(user.uid, next, false).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleDeleteWorkspace = useCallback(
    (id: string) => {
      setWorkspaces((prev) => prev.filter((w) => w.id !== id));
      if (activeWorkspaceId === id) setActiveWorkspaceId('all');
      if (user && cloudReadyRef.current) {
        deleteCloudWorkspace(user.uid, id).catch(() => setSyncStatus('error'));
      }
    },
    [activeWorkspaceId, user]
  );

  const handleDeleteMemory = useCallback(
    (id: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== id));
      if (user && cloudReadyRef.current) {
        deleteCloudMemory(user.uid, id).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleAddWorkspaceTask = useCallback(
    (title: string, workspaceId: string) => {
      const cleaned = title.trim().slice(0, 180);
      if (!cleaned) return;
      const now = Date.now();
      const next: WorkspaceTask = {
        id: makeId(),
        title: cleaned,
        workspaceId: workspaceId || 'general',
        done: false,
        createdAt: now,
        updatedAt: now,
      };
      setWorkspaceTasks((prev) => [next, ...prev]);
      if (user && cloudReadyRef.current) {
        saveCloudWorkspaceTask(user.uid, next).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleToggleWorkspaceTask = useCallback(
    (id: string) => {
      let updatedItem: WorkspaceTask | null = null;
      setWorkspaceTasks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          updatedItem = { ...t, done: !t.done, updatedAt: Date.now() };
          return updatedItem;
        })
      );
      if (updatedItem && user && cloudReadyRef.current) {
        saveCloudWorkspaceTask(user.uid, updatedItem).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleDeleteWorkspaceTask = useCallback(
    (id: string) => {
      setWorkspaceTasks((prev) => prev.filter((t) => t.id !== id));
      if (user && cloudReadyRef.current) {
        deleteCloudWorkspaceTask(user.uid, id).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleToggleMessageStep = useCallback(
    (messageId: string, stepKey: string, defaultChecked: boolean) => {
      if (!activeThreadId) return;
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThreadId
            ? {
                ...t,
                messages: t.messages.map((m) => {
                  if (m.id !== messageId) return m;
                  const currentMap = m.checkedSteps ?? {};
                  const currentVal =
                    stepKey in currentMap ? Boolean(currentMap[stepKey]) : defaultChecked;
                  return {
                    ...m,
                    checkedSteps: { ...currentMap, [stepKey]: !currentVal },
                  };
                }),
              }
            : t
        )
      );
    },
    [activeThreadId]
  );

  const openCanvasWith = useCallback(
    (doc: CanvasDocument) => {
      deactivateCompetingActivities('canvas');
      setCanvasDoc(doc);
      setCanvasOpen(true);
    },
    [deactivateCompetingActivities]
  );

  const handleSaveStudioItem = useCallback(
    (item: StudioHistoryItem) => {
      const normalized: StudioHistoryItem = {
        ...item,
        updatedAt: item.updatedAt || Date.now(),
        createdAt: item.createdAt || item.updatedAt || Date.now(),
      };
      setStudioHistory((prev) => {
        const next = [normalized, ...prev.filter((x) => x.id !== normalized.id)]
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, 80);
        saveLocalStudioHistory(next);
        return next;
      });
      if (user && cloudReadyRef.current) {
        setSyncStatus('syncing');
        saveCloudStudioItem(user.uid, normalized)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  useEffect(() => {
    let active = true;
    void loadVaultItems()
      .then((vaultItems) => {
        if (!active || vaultItems.length === 0) return;
        setStudioHistory((prev) => mergeStudioHistories(prev, vaultItems));
      })
      .catch(() => {
        // ignore offline vault hydration failures
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDeleteStudioItem = useCallback(
    (itemId: string) => {
      void deleteVaultItem(itemId);
      setStudioHistory((prev) => {
        const next = prev.filter((x) => x.id !== itemId);
        saveLocalStudioHistory(next);
        return next;
      });
      if (user && cloudReadyRef.current) {
        setSyncStatus('syncing');
        deleteCloudStudioItem(user.uid, itemId)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleOpenStudioHistoryItem = useCallback(
    (item: StudioHistoryItem) => {
      if (item.kind === 'slides') {
        const deck = item.payload as PreziDeck | undefined;
        if (deck && Array.isArray(deck.frames)) {
          deactivateCompetingActivities('prezi');
          setActiveDeck(deck);
          setPreziOpen(true);
        }
      } else if (item.kind === 'document') {
        const doc = item.payload as StructuredDocData | undefined;
        if (doc && Array.isArray(doc.sections)) {
          deactivateCompetingActivities('doc_studio');
          setActiveStructuredDoc(doc);
          setDocStudioOpen(true);
        }
      } else if (item.kind === 'meeting') {
        const mtg = item.payload as MeetingRecord | undefined;
        if (mtg && typeof mtg.id === 'string') {
          deactivateCompetingActivities('meeting');
          setActiveMeeting(mtg);
          setMeetingCopilotOpen(true);
        }
      } else if (item.kind === 'research') {
        const dossier = item.payload as ResearchDossier | undefined;
        if (dossier && typeof dossier.id === 'string') {
          deactivateCompetingActivities('research');
          setActiveDossier(dossier);
          setResearchDossierOpen(true);
        }
      }
    },
    [deactivateCompetingActivities]
  );

  const handleChangeMood = useCallback(
    (nextMood: ConversationMoodId) => {
      setDefaultMood(nextMood);
      saveDefaultMood(nextMood);
      setToneSubmenuOpen(false);
      setComposerMenuOpen(false);
      if (activeThreadId) {
        setThreads((prev) =>
          prev.map((t) => (t.id === activeThreadId ? { ...t, mood: nextMood } : t))
        );
        if (user && cloudReadyRef.current) {
          updateCloudThreadMood(user.uid, activeThreadId, nextMood).catch(() => {
            // ignore non-critical sync error
          });
        }
      }
      showToast(`Tone set to ${getMoodConfig(nextMood).label}`);
    },
    [activeThreadId, showToast, user]
  );

  const handleAddReminder = useCallback(
    (input: {
      title: string;
      note: string;
      dueAtMs: number;
      sourceKind?: ReminderItem['sourceKind'];
      sourceId?: string;
    }) => {
      const now = Date.now();
      const item: ReminderItem = {
        id: `rem_${makeId()}`,
        title: input.title.trim().slice(0, 180),
        note: (input.note || '').trim().slice(0, 1000),
        dueAtMs: input.dueAtMs,
        sourceKind: input.sourceKind || 'manual',
        sourceId: input.sourceId || '',
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
      setReminders((prev) => {
        const next = [item, ...prev].sort((a, b) => a.dueAtMs - b.dueAtMs);
        saveLocalReminders(next);
        return next;
      });
      if (user && cloudReadyRef.current) {
        saveCloudReminder(user.uid, item).catch(() => setSyncStatus('error'));
      }
      showToast(`Check-in saved: ${item.title}`);
    },
    [showToast, user]
  );

  const handleToggleReminderDone = useCallback(
    (id: string) => {
      let updated: ReminderItem | null = null;
      setReminders((prev) => {
        const next = prev.map((r) => {
          if (r.id !== id) return r;
          updated = {
            ...r,
            status: (r.status === 'done' ? 'open' : 'done') as ReminderItem['status'],
            updatedAt: Date.now(),
          };
          return updated;
        });
        saveLocalReminders(next);
        return next;
      });
      if (updated && user && cloudReadyRef.current) {
        saveCloudReminder(user.uid, updated).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleSnoozeReminder = useCallback(
    (id: string, nextDueAtMs: number) => {
      let updated: ReminderItem | null = null;
      setReminders((prev) => {
        const next = prev.map((r) => {
          if (r.id !== id) return r;
          updated = { ...r, dueAtMs: nextDueAtMs, status: 'open', updatedAt: Date.now() };
          return updated;
        });
        saveLocalReminders(next);
        return next;
      });
      if (updated && user && cloudReadyRef.current) {
        saveCloudReminder(user.uid, updated).catch(() => setSyncStatus('error'));
      }
      showToast('Check-in snoozed');
    },
    [showToast, user]
  );

  const handleDeleteReminder = useCallback(
    (id: string) => {
      setReminders((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveLocalReminders(next);
        return next;
      });
      if (user && cloudReadyRef.current) {
        deleteCloudReminder(user.uid, id).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleUpdateStudioTags = useCallback(
    (itemId: string, tags: string[]) => {
      let updated: StudioHistoryItem | null = null;
      setStudioHistory((prev) => {
        const next = prev.map((it) => {
          if (it.id !== itemId) return it;
          updated = { ...it, tags, updatedAt: Date.now() };
          return updated;
        });
        saveLocalStudioHistory(next);
        return next;
      });
      if (updated && user && cloudReadyRef.current) {
        saveCloudStudioItem(user.uid, updated).catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleDuplicateStudioItem = useCallback(
    (item: StudioHistoryItem) => {
      const now = Date.now();
      const copyId = `${item.kind}_${makeId()}`;
      const copyTitle = `${item.title} (Copy)`.slice(0, 180);
      const payloadCopy = {
        ...(item.payload as unknown as Record<string, unknown>),
        id: copyId,
        createdAt: now,
        ...(item.kind === 'research' ? { topic: copyTitle } : { title: copyTitle }),
      } as StudioHistoryItem['payload'];
      handleSaveStudioItem({
        ...item,
        id: copyId,
        title: copyTitle,
        payload: payloadCopy,
        createdAt: now,
        updatedAt: now,
      });
      showToast(`Duplicated "${item.title}"`);
    },
    [handleSaveStudioItem, showToast]
  );

  const handleDownloadStudioItem = useCallback(
    async (item: StudioHistoryItem) => {
      try {
        if (item.kind === 'slides') {
          await exportPreziToPptx(item.payload as PreziDeck);
          showToast(`Downloaded "${item.title}" (.pptx)`);
        } else if (item.kind === 'document') {
          await exportStructuredDoc(item.payload as StructuredDocData, 'docx');
          showToast(`Downloaded "${item.title}" (.docx)`);
        } else if (item.kind === 'research') {
          const d = item.payload as ResearchDossier;
          await exportStructuredDoc(
            {
              id: d.id,
              title: d.topic || item.title,
              summary: d.executiveSummary || item.summary,
              brand: activeBrandKit,
              sections: [
                ...(d.keyFindings?.length
                  ? [{ heading: 'Key Findings', paragraphs: [], bullets: d.keyFindings }]
                  : []),
                ...(d.sections || []),
              ],
              sources: d.sources || [],
              createdAt: d.createdAt || Date.now(),
            },
            'docx'
          );
          showToast(`Downloaded "${item.title}" (.docx)`);
        } else if (item.kind === 'meeting') {
          const m = item.payload as MeetingRecord;
          const polished = (m.polishedNotes || '').trim();
          const hasDigest = Boolean(
            m.digest &&
              (m.digest.summary || m.digest.topics?.length || m.digest.actionItems?.length)
          );
          if (!polished && !hasDigest) {
            showToast('Open this meeting note and polish it before exporting.');
            return;
          }
          const sections: StructuredDocData['sections'] = [];
          if (polished) {
            let current: StructuredDocData['sections'][number] = {
              heading: 'Summary & Notes',
              paragraphs: [],
              bullets: [],
              checklist: [],
            };
            const flush = () => {
              if (
                current.paragraphs.length > 0 ||
                (current.bullets && current.bullets.length > 0) ||
                (current.checklist && current.checklist.length > 0)
              ) {
                sections.push({
                  heading: current.heading,
                  paragraphs: current.paragraphs,
                  ...(current.bullets && current.bullets.length > 0
                    ? { bullets: current.bullets }
                    : {}),
                  ...(current.checklist && current.checklist.length > 0
                    ? { checklist: current.checklist }
                    : {}),
                });
              }
            };
            for (const rawLine of polished.split(/\r?\n/)) {
              const line = rawLine.trim();
              if (!line) continue;
              if (/^#{1,3}\s+/.test(line)) {
                flush();
                current = {
                  heading: line.replace(/^#{1,3}\s+/, '').trim(),
                  paragraphs: [],
                  bullets: [],
                  checklist: [],
                };
              } else if (/^[-*•]\s+\[[ xX]\]\s+/.test(line)) {
                current.checklist = [
                  ...(current.checklist || []),
                  line.replace(/^[-*•]\s+\[[ xX]\]\s+/, '').trim(),
                ];
              } else if (/^[-*•]\s+/.test(line)) {
                current.bullets = [
                  ...(current.bullets || []),
                  line.replace(/^[-*•]\s+/, '').trim(),
                ];
              } else {
                current.paragraphs.push(line);
              }
            }
            flush();
          } else if (m.digest) {
            for (const t of m.digest.topics || []) {
              sections.push({ heading: t.title, paragraphs: [], bullets: t.points });
            }
            if (m.digest.actionItems?.length) {
              sections.push({
                heading: 'Action Items',
                paragraphs: [],
                checklist: m.digest.actionItems.map((a) =>
                  a.owner ? `${a.text} (${a.owner})` : a.text
                ),
              });
            }
          }
          await exportStructuredDoc(
            {
              id: m.id,
              title: m.title || item.title,
              summary: m.digest?.summary || 'Polished meeting notes prepared by ONENU.',
              brand: activeBrandKit,
              sections:
                sections.length > 0
                  ? sections
                  : [
                      {
                        heading: 'Meeting Notes',
                        paragraphs: [polished || m.digest?.summary || ''],
                      },
                    ],
              createdAt: m.createdAt || Date.now(),
            },
            'docx'
          );
          showToast(`Downloaded "${item.title}" (.docx)`);
        }
      } catch {
        showToast('Could not download that item right now.');
      }
    },
    [activeBrandKit, showToast]
  );

  const handleSharePayload = useCallback(
    async (input: {
      kind: ShareableStudioKind;
      title: string;
      summary: string;
      payload: SharedStudioRecord['payload'];
    }) => {
      if (!user) {
        showToast('Please sign in to create a shareable link.');
        return;
      }
      setStudioBusyLabel('Creating read-only share link…');
      try {
        const shareId = `sh_${makeId().replace(/[^a-zA-Z0-9]/g, '')}`;
        await publishSharedStudioItem(user.uid, {
          id: shareId,
          ...input,
        });
        const shareUrl = `${window.location.origin}${window.location.pathname}?share=${shareId}`;
        setShareCopied(false);
        setShareLinkDialog({ title: input.title, url: shareUrl });
        if (navigator.clipboard?.writeText) {
          navigator.clipboard
            .writeText(shareUrl)
            .then(() => {
              setShareCopied(true);
              showToast('Shareable link copied to clipboard');
            })
            .catch(() => {
              // dialog still shows the copyable link
            });
        }
      } catch {
        showToast('Could not publish share link right now. Please try again.');
      } finally {
        setStudioBusyLabel(null);
      }
    },
    [showToast, user]
  );

  const handleShareStudioItem = useCallback(
    (item: StudioHistoryItem) => {
      if (item.kind === 'meeting') {
        showToast('Meeting notes stay private — share slides, docs, or research dossiers.');
        return;
      }
      void handleSharePayload({
        kind: item.kind,
        title: item.title,
        summary: item.summary,
        payload: item.payload as SharedStudioRecord['payload'],
      });
    },
    [handleSharePayload, showToast]
  );

  const handleCreateStudioByKind = useCallback(
    (kind: StudioItemKind) => {
      if (kind === 'slides') {
        deactivateCompetingActivities('prezi');
        setPreziOpen(true);
      } else if (kind === 'document') {
        deactivateCompetingActivities('doc_studio');
        setDocStudioOpen(true);
      } else if (kind === 'meeting') {
        deactivateCompetingActivities('meeting');
        setMeetingCopilotOpen(true);
      } else {
        deactivateCompetingActivities('research');
        setResearchDossierOpen(true);
      }
    },
    [deactivateCompetingActivities]
  );

  const openMarkdownInDocStudio = useCallback(
    (title: string, sourceText: string) => {
      const cleanTitle = title.trim() || 'Untitled Document';
      const sections: StructuredDocData['sections'] = [];
      let current: StructuredDocData['sections'][number] = {
        heading: 'Overview',
        paragraphs: [],
        bullets: [],
      };
      const flush = () => {
        if (current.paragraphs.length > 0 || (current.bullets && current.bullets.length > 0)) {
          sections.push({
            heading: current.heading,
            paragraphs: current.paragraphs,
            ...(current.bullets && current.bullets.length > 0 ? { bullets: current.bullets } : {}),
          });
        }
      };
      for (const rawLine of sourceText.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        if (/^#{1,3}\s+/.test(line)) {
          flush();
          current = { heading: line.replace(/^#{1,3}\s+/, '').trim(), paragraphs: [], bullets: [] };
        } else if (/^[-*•]\s+/.test(line)) {
          current.bullets = [...(current.bullets || []), line.replace(/^[-*•]\s+/, '').trim()];
        } else if (/^\d+\.\s+/.test(line)) {
          current.bullets = [...(current.bullets || []), line.replace(/^\d+\.\s+/, '').trim()];
        } else {
          current.paragraphs.push(line);
        }
      }
      flush();
      const now = Date.now();
      const nextDoc: StructuredDocData = {
        id: `doc_${now}`,
        title: cleanTitle,
        summary: sections[0]?.paragraphs[0]?.slice(0, 180) || `Sent from ONENU Studio: ${cleanTitle}`,
        docType: 'general',
        workspaceName: activeWorkspace?.name,
        brand: activeBrandKit,
        sections:
          sections.length > 0
            ? sections
            : [{ heading: cleanTitle, paragraphs: [sourceText.trim()] }],
        createdAt: now,
      };
      deactivateCompetingActivities('doc_studio');
      setActiveStructuredDoc(nextDoc);
      setDocStudioOpen(true);
      showToast('Opened in Doc Studio');
    },
    [activeBrandKit, activeWorkspace?.name, deactivateCompetingActivities, showToast]
  );

  const slidesHistory = useMemo(
    () => studioHistory.filter((i) => i.kind === 'slides'),
    [studioHistory]
  );
  const docsHistory = useMemo(
    () => studioHistory.filter((i) => i.kind === 'document'),
    [studioHistory]
  );
  const meetingsHistory = useMemo(
    () => studioHistory.filter((i) => i.kind === 'meeting'),
    [studioHistory]
  );
  const researchHistory = useMemo(
    () => studioHistory.filter((i) => i.kind === 'research'),
    [studioHistory]
  );

  const generatePreziFromSource = useCallback(
    async (opts: { title?: string; sourceText?: string; images?: ChatImage[] }) => {
      deactivateCompetingActivities('prezi');
      setStudioBusyLabel('Designing Live Canvas deck…');
      try {
        const res = await fetch('/api/studio/generate-slides', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: opts.title
              ? `Create an engaging spatial presentation about: ${opts.title}`
              : 'Transform the attached screen capture into a clear presentation.',
            sourceText: opts.sourceText || '',
            images: (opts.images || []).map((img) => ({
              mimeType: img.mimeType,
              data: img.data,
              label: img.label,
            })),
            slideCount: 6,
            workspaceName: activeWorkspace?.name,
            primaryColor: activeBrandKit.primaryColor,
            accentColor: activeBrandKit.accentColor,
            userApiKeys,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.deck) {
          throw new Error(data?.error || 'Could not generate Live Canvas.');
        }
        const now = Date.now();
        const nextDeck: PreziDeck = {
          id: makeId(),
          title: data.deck.title,
          subtitle: data.deck.subtitle || '',
          overviewNote: data.deck.overviewNote || '',
          brand: activeBrandKit,
          frames: data.deck.frames,
          createdAt: now,
        };
        setActiveDeck(nextDeck);
        handleSaveStudioItem({
          id: nextDeck.id,
          kind: 'slides',
          title: nextDeck.title,
          summary: nextDeck.subtitle || nextDeck.overviewNote || `${nextDeck.frames.length} topics`,
          workspaceId: effectiveWorkspaceId,
          payload: nextDeck,
          createdAt: now,
          updatedAt: now,
        });
        setPreziOpen(true);
      } catch (err) {
        setComposerError(
          err instanceof Error ? err.message : 'Unable to generate Live Canvas right now.'
        );
      } finally {
        setStudioBusyLabel(null);
      }
    },
    [
      activeBrandKit,
      activeWorkspace?.name,
      deactivateCompetingActivities,
      effectiveWorkspaceId,
      handleSaveStudioItem,
      userApiKeys,
    ]
  );

  const generateDocFromImages = useCallback(
    async (images: ChatImage[], promptTitle?: string) => {
      deactivateCompetingActivities('doc_studio');
      setStudioBusyLabel('Structuring captured screen into document…');
      setStudioBusyProgress(6);
      const startedAt = Date.now();
      const timer = window.setInterval(() => {
        const elapsedSec = (Date.now() - startedAt) / 1000;
        const pct = Math.min(94, Math.round(6 + 88 * (1 - Math.exp(-elapsedSec / 6.5))));
        setStudioBusyProgress((prev) => (prev === null || pct > prev ? pct : prev));
      }, 200);
      try {
        const res = await fetch('/api/studio/generate-document', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt:
              promptTitle ||
              'Transcribe and organize what is visible into a clean multi-section document.',
            images: images.map((img) => ({
              mimeType: img.mimeType,
              data: img.data,
              label: img.label,
            })),
            workspaceName: activeWorkspace?.name,
            userApiKeys,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.document) {
          throw new Error(data?.error || 'Could not structure document.');
        }
        window.clearInterval(timer);
        setStudioBusyProgress(100);
        const now = Date.now();
        const nextDoc: StructuredDocData = {
          id: makeId(),
          title: data.document.title,
          subtitle: data.document.subtitle || '',
          summary: data.document.summary || '',
          workspaceName: activeWorkspace?.name,
          brand: activeBrandKit,
          sections: data.document.sections,
          createdAt: now,
        };
        setActiveStructuredDoc(nextDoc);
        handleSaveStudioItem({
          id: nextDoc.id,
          kind: 'document',
          title: nextDoc.title,
          summary: nextDoc.summary || nextDoc.subtitle || `${nextDoc.sections.length} sections`,
          workspaceId: effectiveWorkspaceId,
          payload: nextDoc,
          createdAt: now,
          updatedAt: now,
        });
        setDocStudioOpen(true);
      } catch (err) {
        setComposerError(
          err instanceof Error ? err.message : 'Unable to structure screen into document.'
        );
      } finally {
        window.clearInterval(timer);
        setStudioBusyLabel(null);
        setStudioBusyProgress(null);
      }
    },
    [
      activeBrandKit,
      activeWorkspace?.name,
      deactivateCompetingActivities,
      effectiveWorkspaceId,
      handleSaveStudioItem,
      userApiKeys,
    ]
  );

  const handleSnapScreenToSlides = useCallback(() => {
    const liveFrame = captureCurrentScreen();
    const fallback = liveFrame ? [liveFrame] : recentCaptures.slice(0, 2);
    if (fallback.length === 0) {
      setScreenError('Share a screen or attach/upload an image first.');
      return;
    }
    if (window.innerWidth < 1024) setScreenPanelOpen(false);
    generatePreziFromSource({ images: fallback });
  }, [captureCurrentScreen, generatePreziFromSource, recentCaptures]);

  const handleSnapScreenToDocument = useCallback(() => {
    const liveFrame = captureCurrentScreen();
    const fallback = liveFrame ? [liveFrame] : recentCaptures.slice(0, 2);
    if (fallback.length === 0) {
      setScreenError('Share a screen or attach/upload an image first.');
      return;
    }
    if (window.innerWidth < 1024) setScreenPanelOpen(false);
    generateDocFromImages(fallback);
  }, [captureCurrentScreen, generateDocFromImages, recentCaptures]);

  const handleSendToDevice = useCallback(
    (title: string, prompt: string, threadId = '') => {
      const cleanPrompt = prompt.trim().slice(0, 8000);
      if (!user || !cleanPrompt) return;
      sendCloudHandoff(user.uid, {
        id: makeId(),
        title: title || 'Sent from ONENU',
        prompt: cleanPrompt,
        threadId,
        sourceDevice: detectDeviceKind(),
      })
        .then(() => showToast('Sent to your other signed-in devices'))
        .catch(() => setSyncStatus('error'));
    },
    [showToast, user]
  );

  const handleOpenHandoff = useCallback(
    (handoff: DeviceHandoff) => {
      if (handoff.threadId && threads.some((t) => t.id === handoff.threadId)) {
        setActiveThreadId(handoff.threadId);
      }
      setDraft(handoff.prompt);
      window.setTimeout(() => textareaRef.current?.focus(), 40);
      setHandoffs((prev) => prev.filter((h) => h.id !== handoff.id));
      if (user) {
        markCloudHandoffOpened(user.uid, handoff.id).catch(() => {
          // ignore cleanup failure
        });
      }
    },
    [threads, user]
  );

  const handleDismissHandoff = useCallback(
    (id: string) => {
      setHandoffs((prev) => prev.filter((h) => h.id !== id));
      if (user) {
        deleteCloudHandoff(user.uid, id).catch(() => {
          // ignore cleanup failure
        });
      }
    },
    [user]
  );

  const handleConnectWorkspace = useCallback(async () => {
    if (workspaceConnecting) return;
    setWorkspaceConnecting(true);
    try {
      await ensureWorkspaceTokenInteractive();
      setWorkspaceConnected(true);
      showToast('Google Workspace connected for this session');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not connect Google Workspace.'
      );
    } finally {
      setWorkspaceConnecting(false);
    }
  }, [showToast, workspaceConnecting]);

  const handleDisconnectWorkspace = useCallback(() => {
    clearWorkspaceAccessToken();
    setWorkspaceConnected(false);
    showToast('Disconnected Google Workspace session');
  }, [showToast]);

  const activePluginCount = useMemo(
    () => (workspaceConnected ? 1 : 0),
    [workspaceConnected]
  );

  const handleRetryLastTurn = useCallback(() => {
    if (!activeThread || isStreaming) return;
    const msgs = activeThread.messages;
    const lastUserIdx = [...msgs].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const realIdx = msgs.length - 1 - lastUserIdx;
    const lastUser = msgs[realIdx];
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, messages: t.messages.slice(0, realIdx) }
          : t
      )
    );
    sendMessage(lastUser.text, lastUser.images ?? []);
  }, [activeThread, isStreaming, sendMessage]);

  const handleToggleSpeak = useCallback(
    (message: ChatMessage) => {
      if (loadingSpeechMessageId === message.id || speakingMessageId === message.id) {
        stopGeminiSpeech();
        setLoadingSpeechMessageId(null);
        setSpeakingMessageId(null);
        return;
      }
      const clean = stripMarkdownForSpeech(message.text);
      if (!clean) return;
      const selectedPersona = getVoicePersona(voicePersonaId);
      // Unlock Web Audio synchronously inside the user tap so autoplay always works
      unlockGeminiAudio();
      setLoadingSpeechMessageId(message.id);
      setSpeakingMessageId(null);
      void playGeminiSpeech({
        text: clean,
        personaId: selectedPersona.id,
        voice: selectedPersona.geminiVoice || getSavedGeminiVoice(),
        style: selectedPersona.speechStyle,
        onLoading: () => {
          setLoadingSpeechMessageId(message.id);
          setSpeakingMessageId(null);
        },
        onStart: () => {
          setLoadingSpeechMessageId(null);
          setSpeakingMessageId(message.id);
        },
        onEnd: () => {
          setLoadingSpeechMessageId(null);
          setSpeakingMessageId(null);
        },
        onError: (msg) => {
          setLoadingSpeechMessageId(null);
          setSpeakingMessageId(null);
          showToast(msg || 'Could not play voice right now.');
        },
      });
    },
    [loadingSpeechMessageId, showToast, speakingMessageId, voicePersonaId]
  );

  const handleMessageFeedback = useCallback(
    (messageId: string, feedback: 'up' | 'down' | null) => {
      if (!activeThreadId) return;
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThreadId
            ? {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId ? { ...m, feedback } : m
                ),
              }
            : t
        )
      );
      if (feedback) {
        showToast(feedback === 'up' ? 'Thanks for the feedback' : 'Noted, I’ll aim sharper next time');
      }
    },
    [activeThreadId, showToast]
  );

  const handleShareMessage = useCallback(
    async (message: ChatMessage) => {
      const shareText = message.text.trim();
      if (!shareText) return;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'ONENU', text: shareText });
          return;
        } catch {
          // user cancelled or share unavailable — fall through to clipboard copy
        }
      }
      const ok = await copyTextToClipboard(shareText);
      if (ok) showToast('Response copied to share');
    },
    [showToast]
  );

  const handleCoPilotAction = useCallback(
    (action: CoPilotPillAction, message: ChatMessage) => {
      if (action.kind === 'live-canvas') {
        generatePreziFromSource({
          title: deriveCanvasTitle(message.text),
          sourceText: message.text,
          images: message.images,
        });
      } else if (action.kind === 'doc-studio') {
        deactivateCompetingActivities('doc_studio');
        const nextDoc = markdownToStructuredDoc(
          deriveCanvasTitle(message.text),
          message.text,
          activeBrandKit,
          activeWorkspace?.name,
          message.sources
        );
        setActiveStructuredDoc(nextDoc);
        setDocStudioOpen(true);
      } else if (action.kind === 'meeting-notes') {
        deactivateCompetingActivities('meeting');
        setMeetingCopilotOpen(true);
      } else if (action.kind === 'voice-settings') {
        openSettingsSection('voice');
      } else if (action.kind === 'web-search' && action.query) {
        setWebSearch(true);
        sendMessage(`Search the web for current information on: ${action.query}`, []);
      }
    },
    [
      activeBrandKit,
      activeWorkspace?.name,
      deactivateCompetingActivities,
      generatePreziFromSource,
      openSettingsSection,
      sendMessage,
    ]
  );

  const startGeminiDictation = useCallback(async () => {
    unlockGeminiAudio();
    if (!canRecordAudio) {
      showToast('Voice input is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        setIsListening(false);
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        audioChunksRef.current = [];
        if (composerDictationCancelledRef.current || blob.size < 400) return;

        setIsTranscribingVoice(true);
        try {
          const text = await transcribeAudioBlob(blob);
          if (text) {
            pendingVoiceReplyRef.current = true;
            setDraft((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
            textareaRef.current?.focus();
          } else {
            showToast('Could not catch any speech — try speaking a little closer.');
          }
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Could not transcribe voice note.'
          );
        } finally {
          setIsTranscribingVoice(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
      showToast('Listening — tap the mic again when finished speaking.');
    } catch {
      setIsListening(false);
      showToast('Microphone access was blocked. Allow mic permission in your browser and try again.');
    }
  }, [canRecordAudio, showToast]);

  const handleToggleVoice = useCallback(() => {
    if (isTranscribingVoice) return;
    unlockGeminiAudio();
    stopGeminiSpeech();
    setLoadingSpeechMessageId(null);
    setSpeakingMessageId(null);

    if (isListening) {
      composerDictationCancelledRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          setIsListening(false);
        }
        return;
      }
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    deactivateCompetingActivities('composer_voice');
    composerDictationCancelledRef.current = false;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startGeminiDictation();
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      draftBeforeSpeechRef.current = draft.trim() ? `${draft.trim()} ` : '';
      let receivedAnyResult = false;
      let fellBack = false;

      rec.onresult = (event) => {
        receivedAnyResult = true;
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          pendingVoiceReplyRef.current = true;
        }
        setDraft(draftBeforeSpeechRef.current + transcript);
      };
      rec.onerror = () => {
        recognitionRef.current = null;
        if (!receivedAnyResult && canRecordAudio && !fellBack) {
          fellBack = true;
          void startGeminiDictation();
          return;
        }
        setIsListening(false);
        showToast('Voice recognition was interrupted. Try tapping the mic again.');
      };
      rec.onend = () => {
        if (!fellBack) setIsListening(false);
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      if (canRecordAudio) {
        void startGeminiDictation();
      } else {
        setIsListening(false);
        showToast('Voice input could not start in this browser.');
      }
    }
  }, [
    canRecordAudio,
    deactivateCompetingActivities,
    draft,
    isListening,
    isTranscribingVoice,
    showToast,
    startGeminiDictation,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isStreaming) return;
      sendMessage();
    } else if (!enterToSend && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (isStreaming) return;
      sendMessage();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      handleImageFiles(imageFiles, 'paste');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      handleImageFiles(e.dataTransfer.files, 'upload');
    }
  };

  const handleQuickScreenPrompt = (prompt: string) => {
    const frame = captureCurrentScreen();
    if (!frame) {
      setScreenError('Wait a moment for the screen video feed to appear, then try again.');
      return;
    }
    // Collapse mobile bottom sheet after tapping a prompt so user sees the reply immediately
    if (window.innerWidth < 1024) {
      setScreenPanelOpen(false);
    }
    sendMessage(prompt, [frame]);
  };

  const canSend =
    draft.trim().length > 0 ||
    attachments.length > 0 ||
    Boolean(screenStream && autoCapture);

  if (sharedViewId) {
    return (
      <SharedViewPage
        shareId={sharedViewId}
        onOpenApp={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setSharedViewId(null);
        }}
      />
    );
  }

  if (isCheckingAuth) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center gap-4 bg-[#EFF3F8] dark:bg-[#0B0F14] text-slate-950 dark:text-slate-100">
        <OnenuLogo size={64} className="animate-pulse shadow-lg shadow-[#0F52BA]/20" />
        <OnenuWordmark size="md" />
      </div>
    );
  }

  if (!user) {
    return (
      <SignInScreen
        onSignIn={handleSignIn}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  return (
    <div
      className="h-dvh w-full flex overflow-hidden bg-white dark:bg-[#0B0F14] text-slate-950 dark:text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden always-mounted video element for reliable screen frame capture */}
      <OfflineIndicator />
      <video
        ref={hiddenVideoRef}
        muted
        playsInline
        autoPlay
        aria-hidden="true"
        className="hidden"
      />

      {/* Hidden file inputs for screenshots and rear camera */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleImageFiles(e.target.files, 'upload');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleImageFiles(e.target.files, 'camera');
          }
          e.target.value = '';
        }}
      />

      {/* Left History Sidebar */}
      <Sidebar
        threads={threads}
        activeThreadId={activeThreadId}
        savedFileCount={savedFiles.length}
        memoryCount={memories.length}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onOpenFiles={() => openSidebarPage('files')}
        onOpenMemory={() => openSidebarPage('memory')}
        onSelectThread={(id) => {
          deactivateCompetingActivities();
          setActiveThreadId(id);
          setComposerError(null);
        }}
        onDeleteThread={handleDeleteThread}
        onTogglePinThread={handleTogglePinThread}
        onRenameThread={handleRenameThread}
        onOpenAbout={() => openSidebarPage('about')}
        onOpenSettings={() => openSidebarPage('settings')}
        onSelectWorkspace={handleSelectWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onUpdateWorkspace={handleUpdateWorkspace}
        onDeleteWorkspace={handleDeleteWorkspace}
        workspaceConnected={workspaceConnected}
        workspaceConnecting={workspaceConnecting}
        activePluginCount={activePluginCount}
        onConnectWorkspace={handleConnectWorkspace}
        onOpenWorkspaceHub={() => {
          setWorkspaceHubTab('drive');
          openSidebarPage('workspace');
        }}
        onOpenPlugins={() => openSidebarPage('plugins')}
        dueReminderCount={dueReminders.length}
        onOpenReminders={() => openSidebarPage('reminders')}
        openTaskCount={openWorkspaceTaskCount}
        onOpenTasks={() => openSidebarPage('tasks')}
        onOpenBriefing={() => openSidebarPage('briefing')}
      />

      {/* Main Chat Column */}
      <main className="relative flex-1 flex flex-col min-w-0 h-full bg-white dark:bg-[#0B0F14]">
        {/* Drag-and-drop overlay */}
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-[#0F52BA]/8 dark:bg-[#60A5FA]/10 border-2 border-dashed border-[#0F52BA] dark:border-[#60A5FA] m-3 rounded-2xl">
            <div className="rounded-xl bg-white dark:bg-[#131922] px-5 py-3 shadow-md text-sm font-medium text-slate-900 dark:text-slate-100">
              Drop screenshot or image to read it
            </div>
          </div>
        )}

        {/* Top Bar */}
        <header className="h-14 px-3 sm:px-5 border-b border-slate-200/95 dark:border-slate-800/90 flex items-center justify-between gap-4 shrink-0 bg-white/95 dark:bg-[#0B0F14]/95 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open chat history"
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 shrink-0">
              <OnenuLogo size={38} glow />
              <OnenuWordmark size="md" />
            </div>

            {activeWorkspace && (
              <>
                <span aria-hidden="true" className="hidden md:inline text-slate-400 dark:text-slate-700 select-none">
                  /
                </span>
                <span className="hidden md:inline text-[12.5px] font-semibold text-[#0B47A9] dark:text-[#93C5FD] truncate max-w-[140px]">
                  {activeWorkspace.name}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                deactivateCompetingActivities('studio_hub');
                setStudioHubOpen(true);
              }}
              aria-label="Open Onenu Studio"
              title="Onenu Studio"
              className="relative min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-300/90 dark:border-slate-700/80 bg-[#0F52BA]/[0.07] dark:bg-slate-800/60 text-[#0B47A9] dark:text-[#60A5FA] hover:bg-[#0F52BA]/15 dark:hover:bg-[#3B82F6]/15 hover:border-[#0F52BA]/45 dark:hover:border-[#60A5FA]/35 transition-colors shrink-0"
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {canvasDoc && (
              <button
                type="button"
                onClick={() => {
                  if (canvasOpen) {
                    setCanvasOpen(false);
                  } else {
                    deactivateCompetingActivities('canvas');
                    setCanvasOpen(true);
                  }
                }}
                aria-label="Toggle side canvas"
                title="Toggle side canvas"
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                  canvasOpen
                    ? 'bg-[#0F52BA]/12 text-[#0B47A9] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <PanelRightOpen className="w-4 h-4" />
                <span className="hidden sm:inline">Canvas</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNewChat}
              aria-label="New chat"
              title="New chat"
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <MessageSquarePlus className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Cross-Device Handoff Banner */}
        {handoffs.length > 0 && (
          <div className="px-3 sm:px-5 py-2.5 bg-[#0F52BA]/6 dark:bg-[#60A5FA]/10 border-b border-[#0F52BA]/20 dark:border-[#60A5FA]/20 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="w-4 h-4 text-[#0F52BA] dark:text-[#93C5FD] shrink-0" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                  Handoff from {handoffs[0].sourceDevice}: {handoffs[0].title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenHandoff(handoffs[0])}
                className="min-h-[32px] px-3 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-xs font-medium transition-colors"
              >
                Open in chat
              </button>
              <button
                type="button"
                onClick={() => handleDismissHandoff(handoffs[0].id)}
                aria-label="Dismiss handoff"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/70 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Subtle Due Check-In Banner */}
        {dueReminders.length > 0 && (
          <div className="px-3 sm:px-5 py-2 bg-amber-500/8 dark:bg-amber-500/12 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                Check-in: {dueReminders[0].title}{' '}
                <span className="text-amber-700 dark:text-amber-300 font-normal">
                  · {formatReminderDue(dueReminders[0].dueAtMs).label}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleReminderDone(dueReminders[0].id)}
                className="min-h-[28px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-medium"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => openSidebarPage('reminders')}
                className="min-h-[28px] px-2.5 rounded-lg border border-amber-500/35 text-amber-800 dark:text-amber-200 text-[11px] font-medium hover:bg-amber-500/10"
              >
                View ({dueReminders.length})
              </button>
            </div>
          </div>
        )}

        {/* Studio Conversion Progress Banner */}
        {studioBusyLabel && (
          <div className="mx-3 sm:mx-6 mt-2.5 rounded-xl border border-[#0F52BA]/25 bg-[#0F52BA]/6 dark:bg-[#60A5FA]/10 px-3.5 py-2.5 space-y-1.5 text-xs font-medium text-[#0F52BA] dark:text-[#93C5FD] shrink-0">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
                <span className="truncate">{studioBusyLabel}</span>
              </div>
              {studioBusyProgress !== null && (
                <span className="font-semibold tabular-nums shrink-0">{studioBusyProgress}%</span>
              )}
            </div>
            {studioBusyProgress !== null && (
              <div className="h-1.5 w-full rounded-full bg-[#0F52BA]/15 dark:bg-[#60A5FA]/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F52BA] dark:bg-[#60A5FA] transition-all duration-200 ease-out"
                  style={{ width: `${studioBusyProgress}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Toast Notification */}
        {toastNotice && (
          <div
            role="status"
            className="mx-3 sm:mx-6 mt-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200 shrink-0"
          >
            <span className="truncate font-medium">{toastNotice.title}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toastNotice.linkUrl && (
                <a
                  href={toastNotice.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline hover:no-underline"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setToastNotice(null)}
                aria-label="Dismiss notification"
                className="p-0.5 rounded hover:bg-emerald-200/50 dark:hover:bg-emerald-900/40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Message Area */}
        <div className="flex-1 overflow-y-auto scroll-thin">
          {!activeThread || activeThread.messages.length === 0 ? (
            <CompanionHome
              key={`new-chat-${newChatSeq}`}
              headline={newChatPrompt.headline}
              subline={newChatPrompt.subline}
              mood={activeMood}
            />
          ) : (
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7">
              {activeThread.messages.map((msg, idx) => {
                let prevUserText = '';
                if (msg.role === 'assistant') {
                  for (let k = idx - 1; k >= 0; k--) {
                    if (activeThread.messages[k].role === 'user') {
                      prevUserText = activeThread.messages[k].text;
                      break;
                    }
                  }
                }
                const isLastAssistant =
                  msg.role === 'assistant' && idx === activeThread.messages.length - 1;
                return (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  previousUserText={prevUserText}
                  isStreaming={isStreaming && msg.id === streamingMessageId}
                  streamingStatus={msg.id === streamingMessageId ? streamingStatus : ''}
                  isSpeaking={speakingMessageId === msg.id}
                  isLoadingSpeech={loadingSpeechMessageId === msg.id}
                  onToggleSpeak={handleToggleSpeak}
                  onFeedback={handleMessageFeedback}
                  onRegenerate={isLastAssistant && !isStreaming ? handleRetryLastTurn : undefined}
                  onShareMessage={handleShareMessage}
                  onCoPilotAction={handleCoPilotAction}
                  onRetry={
                    msg.error && idx === activeThread.messages.length - 1
                      ? handleRetryLastTurn
                      : undefined
                  }
                  onPreviewImage={setPreviewImage}
                  onToggleStep={handleToggleMessageStep}
                  onOpenCanvas={(m) =>
                    openCanvasWith({
                      id: m.id,
                      title: deriveCanvasTitle(m.text),
                      content: m.text,
                      sourceMessageId: m.id,
                      updatedAt: Date.now(),
                    })
                  }
                  onSaveToDocs={(m) =>
                    setPendingWsAction({
                      kind: 'create_doc',
                      title: deriveCanvasTitle(m.text),
                      content: m.text,
                    })
                  }
                  onDraftInGmail={(m) =>
                    setPendingWsAction({
                      kind: 'create_draft',
                      to: '',
                      subject: deriveCanvasTitle(m.text),
                      body: m.text,
                    })
                  }
                  onCreateCalendarEvent={(m) => {
                    const start = new Date(Date.now() + 60 * 60 * 1000);
                    const end = new Date(start.getTime() + 60 * 60 * 1000);
                    setPendingWsAction({
                      kind: 'create_event',
                      summary: deriveCanvasTitle(m.text),
                      startIso: start.toISOString(),
                      endIso: end.toISOString(),
                      location: '',
                      description: m.text.slice(0, 1200),
                    });
                  }}
                  onPinMemory={(m) => {
                    const cleanFact = m.text.replace(/[#*_`>]/g, '').trim().slice(0, 380);
                    if (cleanFact) {
                      handleAddMemory(cleanFact, effectiveWorkspaceId);
                      showToast('Pinned to ONENU memory');
                    }
                  }}
                  onSendToDevice={(m) =>
                    handleSendToDevice(
                      activeThread.title || deriveCanvasTitle(m.text),
                      m.text,
                      activeThread.id
                    )
                  }
                  onMakeSlides={(m) =>
                    generatePreziFromSource({
                      title: deriveCanvasTitle(m.text),
                      sourceText: m.text,
                      images: m.images,
                    })
                  }
                  onExportDocument={(m) => {
                    deactivateCompetingActivities('doc_studio');
                    const nextDoc = markdownToStructuredDoc(
                      deriveCanvasTitle(m.text),
                      m.text,
                      activeBrandKit,
                      activeWorkspace?.name,
                      m.sources
                    );
                    setActiveStructuredDoc(nextDoc);
                    handleSaveStudioItem({
                      id: nextDoc.id,
                      kind: 'document',
                      title: nextDoc.title,
                      summary: nextDoc.summary || nextDoc.subtitle || `${nextDoc.sections.length} sections`,
                      workspaceId: effectiveWorkspaceId,
                      payload: nextDoc,
                      createdAt: nextDoc.createdAt || Date.now(),
                      updatedAt: Date.now(),
                    });
                    setDocStudioOpen(true);
                  }}
                />
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer */}
        <div className="px-3 sm:px-6 pt-2 pb-safe bg-gradient-to-t from-white via-white to-white/80 dark:from-[#0B0F14] dark:via-[#0B0F14] dark:to-[#0B0F14]/80 shrink-0">
          <div className="max-w-3xl mx-auto space-y-2">
            {composerError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/90 dark:bg-red-950/40 px-3.5 py-2 text-[13px] text-red-700 dark:text-red-300"
              >
                <span>{composerError}</span>
                <button
                  type="button"
                  onClick={() => setComposerError(null)}
                  aria-label="Dismiss error"
                  className="p-1 hover:bg-red-100 dark:hover:bg-red-900/40 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="rounded-2xl border border-slate-300/90 dark:border-slate-800 bg-[#F6F8FC] dark:bg-[#131922] focus-within:border-[#0F52BA]/75 dark:focus-within:border-[#60A5FA]/50 focus-within:bg-white dark:focus-within:bg-[#141B25] transition-all shadow-[0_2px_10px_rgba(15,23,42,0.05)] focus-within:shadow-[0_4px_18px_rgba(15,82,186,0.10)]">
              {/* Active saved AI files strip */}
              {enabledSavedFiles.length > 0 && (
                <div className="flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-1 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-slate-800 dark:text-slate-300">
                    <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#0B47A9] dark:text-[#60A5FA]" />
                    <span className="truncate">
                      Using {enabledSavedFiles.length}{' '}
                      {enabledSavedFiles.length === 1 ? 'saved file' : 'saved files'}
                      {enabledSavedFiles.length === 1 ? ` · ${enabledSavedFiles[0].name}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openSidebarPage('files')}
                    className="text-[#0B47A9] dark:text-[#60A5FA] font-semibold hover:underline whitespace-nowrap shrink-0"
                  >
                    Manage
                  </button>
                </div>
              )}

              {/* Live screen auto-read strip */}
              {screenStream && (
                <div className="flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-1 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-[#0B47A9] dark:text-[#60A5FA]">
                    <ScanEye className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate font-medium">
                      {autoCapture
                        ? 'Live screen frame attached automatically on send'
                        : 'Screen sharing paused on send (manual capture)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAutoCapture((prev) => !prev)}
                      className="text-slate-700 dark:text-slate-300 hover:underline whitespace-nowrap"
                    >
                      {autoCapture ? 'Manual' : 'Auto'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureToComposer}
                      className="text-[#0B47A9] dark:text-[#60A5FA] font-semibold hover:underline whitespace-nowrap"
                    >
                      Snap now
                    </button>
                  </div>
                </div>
              )}

              {/* Attached image thumbnails */}
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 px-3 pt-3">
                  {attachments.map((img) => (
                    <div
                      key={img.id}
                      className="relative group rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewImage(img)}
                        className="block"
                        aria-label={`Preview ${img.label}`}
                      >
                        <img
                          src={img.previewUrl}
                          alt={img.label}
                          className="h-16 w-20 object-cover block"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        aria-label={`Remove ${img.label}`}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/85 text-white flex items-center justify-center hover:bg-slate-950 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val.trim()) pendingVoiceReplyRef.current = false;
                  setDraft(val);
                }}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder={
                  screenStream
                    ? 'Ask me anything about what is on your screen...'
                    : COMPOSER_PLACEHOLDERS[placeholderIdx]
                }
                aria-label="Message input"
                className="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-[15px] leading-relaxed text-slate-950 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none max-h-[180px] scroll-thin"
              />

              {/* Composer Toolbar */}
              <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
                {/* Left: Collapsed Tools Popover (+) first, then Read screen */}
                <div className="flex items-center gap-1 min-w-0">
                  <div ref={composerMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen((prev) => {
                          if (prev) setToneSubmenuOpen(false);
                          return !prev;
                        });
                      }}
                      aria-haspopup="menu"
                      aria-expanded={composerMenuOpen}
                      aria-label="More chat options"
                      title="Attach, tone, search, and tools"
                      className={`h-[38px] w-[38px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                        composerMenuOpen
                          ? 'bg-slate-200 text-slate-950 dark:bg-slate-700 dark:text-slate-100'
                          : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Plus
                        className={`w-5 h-5 transition-transform duration-150 ${
                          composerMenuOpen ? 'rotate-45' : ''
                        }`}
                      />
                    </button>

                    {composerMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Chat tools"
                        className="absolute bottom-full left-0 mb-2 w-64 max-h-[72dvh] overflow-y-auto scroll-thin rounded-2xl border border-slate-300/90 dark:border-slate-800 bg-white dark:bg-[#131922] shadow-xl py-1.5 z-30"
                      >
                        <div className="px-3.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          Attach &amp; Search
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            uploadInputRef.current?.click();
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <ImagePlus className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
                          <span className="truncate">Upload image</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            cameraInputRef.current?.click();
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <Camera className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
                          <span className="truncate">Camera</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            openSidebarPage('files');
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center justify-between gap-3 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <FolderOpen className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
                            <span className="truncate">Files</span>
                          </span>
                          {enabledSavedFiles.length > 0 && (
                            <span className="text-xs text-[#0B47A9] dark:text-[#60A5FA] font-semibold tabular-nums shrink-0">
                              {enabledSavedFiles.length}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={webSearch}
                          onClick={() => {
                            setWebSearch((prev) => !prev);
                            setComposerMenuOpen(false);
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center justify-between gap-3 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <Globe
                              className={`w-4 h-4 shrink-0 ${
                                webSearch
                                  ? 'text-[#0B47A9] dark:text-[#60A5FA]'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            />
                            <span className="truncate">Web search</span>
                          </span>
                          {webSearch && (
                            <Check className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
                          )}
                        </button>

                        <div className="my-1.5 border-t border-slate-200 dark:border-slate-800" />
                        <div className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          Tools &amp; Workspace
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          aria-expanded={toneSubmenuOpen}
                          onClick={() => setToneSubmenuOpen((prev) => !prev)}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center justify-between gap-2 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ml-0.5 mr-0.5 ${activeMoodConfig.dotClass}`}
                            />
                            <span className="truncate">Tone &amp; voice</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-600 dark:text-slate-400 shrink-0">
                            <span>{activeMoodConfig.label}</span>
                            {toneSubmenuOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </button>

                        {toneSubmenuOpen && (
                          <div className="mx-2 mb-1.5 rounded-xl bg-[#F1F5F9] dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 py-1">
                            {CONVERSATION_MOODS.map((m) => {
                              const selected = m.id === activeMood;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={selected}
                                  onClick={() => handleChangeMood(m.id)}
                                  className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors ${
                                    selected ? 'bg-white dark:bg-slate-800/50' : ''
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${m.dotClass}`} />
                                    <div className="min-w-0">
                                      <div className="text-[12px] font-semibold text-slate-950 dark:text-slate-100">
                                        {m.label}
                                      </div>
                                      <div className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate">
                                        {m.shortDesc}
                                      </div>
                                    </div>
                                  </div>
                                  {selected && (
                                    <Check className="w-3.5 h-3.5 text-[#0B47A9] dark:text-sky-400 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            setDraft((prev) =>
                              prev.trim()
                                ? prev
                                : 'Generate an image of '
                            );
                            window.setTimeout(() => textareaRef.current?.focus(), 40);
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <Wand2 className="w-4 h-4 shrink-0 text-[#0B47A9] dark:text-[#60A5FA]" />
                          <span className="truncate">Generate image</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            openCanvasWith(
                              canvasDoc ?? {
                                id: makeId(),
                                title: activeThread?.title || 'ONENU Canvas',
                                content: draft.trim() || '# Notes\n\n- [ ] First step',
                                updatedAt: Date.now(),
                              }
                            );
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <PanelRightOpen className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
                          <span className="truncate">Side canvas</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            openSidebarPage('workspace');
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <Briefcase className="w-4 h-4 shrink-0 text-[#0B47A9] dark:text-[#60A5FA]" />
                          <span className="truncate">Google Workspace</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            const lastMsgText =
                              activeThread?.messages[activeThread.messages.length - 1]?.text || '';
                            const payloadText = draft.trim() || lastMsgText;
                            if (!payloadText) {
                              setComposerError('Type a note or open a chat first to send it to your other device.');
                              return;
                            }
                            handleSendToDevice(
                              activeThread?.title || 'Continue on this device',
                              payloadText,
                              activeThread?.id || ''
                            );
                          }}
                          className="w-full min-h-[38px] px-3.5 py-1.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        >
                          <Smartphone className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
                          <span className="truncate">Send to other device</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (screenPanelOpen) {
                        setScreenPanelOpen(false);
                      } else {
                        deactivateCompetingActivities('screen_panel');
                        setScreenPanelOpen(true);
                      }
                    }}
                    aria-pressed={screenPanelOpen || Boolean(screenStream)}
                    className={`min-h-[38px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      screenStream
                        ? 'bg-[#0F52BA]/12 text-[#0B47A9] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                        : screenPanelOpen
                          ? 'bg-slate-200/85 text-slate-950 dark:bg-slate-700 dark:text-slate-100'
                          : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Monitor className="w-4 h-4 shrink-0" />
                    <span>{screenStream ? 'Sharing' : 'Read screen'}</span>
                  </button>
                </div>

                {/* Right-side Voice Input and interchangeable Voice Conversation / Send / Stop button */}
                <div className="flex items-center gap-1 shrink-0">
                  {(hasSpeechInput || canRecordAudio) && (
                    <button
                      type="button"
                      onClick={handleToggleVoice}
                      disabled={isTranscribingVoice}
                      aria-label={
                        isTranscribingVoice
                          ? 'Transcribing voice input'
                          : isListening
                            ? 'Stop voice input'
                            : 'Start voice input'
                      }
                      title={
                        isTranscribingVoice
                          ? 'Transcribing speech…'
                          : isListening
                            ? 'Stop listening'
                            : 'Voice input'
                      }
                      className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors shrink-0 disabled:opacity-60 ${
                        isListening
                          ? 'bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400 animate-pulse'
                          : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isTranscribingVoice ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isListening ? (
                        <MicOff className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      aria-label="Stop generating"
                      title="Stop generating"
                      className="min-h-[38px] min-w-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-[13px] font-medium transition-colors shrink-0"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span className="hidden sm:inline">Stop</span>
                    </button>
                  ) : canSend ? (
                    <button
                      type="button"
                      onClick={() => sendMessage()}
                      aria-label="Send message"
                      title="Send message"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0F52BA] text-white hover:bg-[#0B439B] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] transition-all duration-150 shrink-0 shadow-sm"
                    >
                      <ArrowUp className="w-4 h-4 stroke-[2.25]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        deactivateCompetingActivities('voice_mode');
                        unlockGeminiAudio();
                        setVoiceModeOpen(true);
                      }}
                      aria-label="Start live voice conversation"
                      title="Voice conversation"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0F52BA]/14 text-[#0B47A9] hover:bg-[#0F52BA]/22 dark:bg-[#60A5FA]/15 dark:text-[#93C5FD] dark:hover:bg-[#60A5FA]/25 transition-all duration-150 shrink-0"
                    >
                      <AudioLines className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Right Screen Reader Panel (Desktop column / Mobile bottom sheet) */}
      <ScreenPanel
        isOpen={screenPanelOpen}
        onClose={() => setScreenPanelOpen(false)}
        stream={screenStream}
        canShareLive={canShareLive}
        screenError={screenError}
        autoCapture={autoCapture}
        onToggleAutoCapture={() => setAutoCapture((prev) => !prev)}
        watchEnabled={watchEnabled}
        watchRule={watchRule}
        watchStatus={watchStatus}
        lastWatchAlert={lastWatchAlert}
        onChangeWatchRule={(rule) => {
          setWatchRule(rule);
          if (!rule.trim()) setWatchEnabled(false);
        }}
        onToggleWatch={() => setWatchEnabled((prev) => !prev)}
        onStartShare={startScreenShare}
        onStopShare={stopScreenShare}
        onCaptureNow={handleCaptureToComposer}
        onQuickPrompt={handleQuickScreenPrompt}
        onPickUpload={() => uploadInputRef.current?.click()}
        onPickCamera={() => cameraInputRef.current?.click()}
        recentCaptures={recentCaptures}
        onAttachRecent={(img) => {
          setAttachments((prev) => {
            if (prev.some((p) => p.id === img.id)) return prev;
            return [...prev.slice(-3), img];
          });
          textareaRef.current?.focus();
        }}
        onPreviewImage={setPreviewImage}
        onSnapToSlides={handleSnapScreenToSlides}
        onSnapToDocument={handleSnapScreenToDocument}
      />

      {/* Interactive Side Canvas */}
      <CanvasPanel
        doc={canvasDoc}
        isOpen={canvasOpen}
        brandKit={activeBrandKit}
        workspaceName={activeWorkspace?.name}
        onClose={() => setCanvasOpen(false)}
        onChangeDoc={setCanvasDoc}
        onRefineWithAi={(doc) => {
          if (window.innerWidth < 1024) setCanvasOpen(false);
          sendMessage(
            `Please refine and improve this Canvas draft titled "${doc.title}":\n\n${doc.content}`,
            []
          );
        }}
        onSaveToGoogleDocs={(doc) =>
          setPendingWsAction({
            kind: 'create_doc',
            title: doc.title,
            content: doc.content,
          })
        }
        onDraftInGmail={(doc) =>
          setPendingWsAction({
            kind: 'create_draft',
            to: '',
            subject: doc.title,
            body: doc.content,
          })
        }
        onConvertToSlides={(doc) =>
          generatePreziFromSource({ title: doc.title, sourceText: doc.content })
        }
        onNotify={(msg) => showToast(msg)}
      />

      {/* Persistent AI Files Drawer */}
      <FilesDrawer
        isOpen={filesOpen}
        onClose={() => closeSidebarPage('files')}
        onBack={() => goBackSidebarPage('files')}
        files={savedFiles}
        isUploading={isUploadingFiles}
        uploadError={fileUploadError}
        onUploadFiles={handleUploadLibraryFiles}
        onToggleFile={handleToggleSavedFile}
        onDeleteFile={handleDeleteSavedFile}
        onAskAboutFile={(file) => {
          if (!file.enabled) handleToggleSavedFile(file.id);
          closeSidebarPage('files');
          setDraft(`Please read and summarize "${file.name}" for me.`);
          setTimeout(() => textareaRef.current?.focus(), 50);
        }}
        onClearError={() => setFileUploadError(null)}
      />

      {/* Pinned Memory Manager */}
      <MemoryModal
        isOpen={memoryOpen}
        onClose={() => closeSidebarPage('memory')}
        onBack={() => goBackSidebarPage('memory')}
        memories={memories}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
      />

      {/* Google Workspace Hub & Confirmation Modal */}
      <WorkspaceHubModal
        isOpen={workspaceHubOpen}
        initialTab={workspaceHubTab}
        onClose={() => closeSidebarPage('workspace')}
        onBack={() => goBackSidebarPage('workspace')}
        onSendPromptToChat={(prompt) => sendMessage(prompt, [])}
        onRequestMutation={(action) => setPendingWsAction(action)}
      />

      {/* Plugins & External Integrations Hub */}
      <PluginsModal
        isOpen={pluginsOpen}
        onClose={() => closeSidebarPage('plugins')}
        onBack={() => goBackSidebarPage('plugins')}
        workspaceConnected={workspaceConnected}
        workspaceConnecting={workspaceConnecting}
        onConnectWorkspace={handleConnectWorkspace}
        onDisconnectWorkspace={handleDisconnectWorkspace}
        onOpenWorkspaceHub={(tab = 'drive') => {
          setWorkspaceHubTab(tab);
          openSidebarPage('workspace');
        }}
        onNewGoogleDoc={() =>
          setPendingWsAction({
            kind: 'create_doc',
            title: activeThread?.title || 'ONENU Notes',
            content: '',
          })
        }
      />

      <WorkspaceConfirmDialog
        action={pendingWsAction}
        userApiKeys={userApiKeys}
        onClose={() => setPendingWsAction(null)}
        onComplete={(summary, externalUrl) => showToast(summary, externalUrl)}
      />

      <AboutOnenuModal
        isOpen={aboutOpen}
        onClose={() => closeSidebarPage('about')}
        onBack={() => goBackSidebarPage('about')}
        onAskAboutCreator={(prompt) => sendMessage(prompt, [])}
      />

      {/* Settings Modal (account status, collapsible AI models, persona, preferences, install, history) */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => closeSidebarPage('settings')}
        onBack={() => goBackSidebarPage('settings')}
        initialSection={settingsInitialSection}
        voicePersonaId={voicePersonaId}
        onChangeVoicePersona={(id) => {
          setVoicePersonaId(id);
          showToast(`Voice set to ${getVoicePersona(id).name}`);
        }}
        providers={effectiveProviders}
        selectedProviderId={selectedProviderId}
        onSelectProvider={(id) => setSelectedProviderId(id)}
        userApiKeys={userApiKeys}
        onSaveUserApiKey={handleSaveUserApiKey}
        onRemoveUserApiKey={handleRemoveUserApiKey}
        isDark={isDark}
        onSetTheme={(dark) => setIsDark(dark)}
        enterToSend={enterToSend}
        onToggleEnterToSend={() => setEnterToSend((prev) => !prev)}
        defaultWebSearch={defaultWebSearch}
        onToggleDefaultWebSearch={() => {
          setDefaultWebSearch((prev) => {
            const next = !prev;
            setWebSearch(next);
            return next;
          });
        }}
        threadCount={threads.length}
        onExportChats={handleExportChats}
        onClearAllChats={handleClearAllChats}
        customInstructions={customInstructions}
        onChangeCustomInstructions={setCustomInstructions}
        userName={user.displayName}
        userEmail={user.email}
        userPhotoUrl={user.photoURL}
        onSignOut={handleSignOut}
        syncStatus={syncStatus}
      />

      {/* Full-Screen Hands-Free Visual Voice Conversation Mode */}
      <VoiceModeOverlay
        isOpen={voiceModeOpen}
        onClose={() => setVoiceModeOpen(false)}
        providerId={selectedProviderId}
        userApiKeys={userApiKeys}
        webSearch={webSearch}
        customInstructions={customInstructions}
        workspaceName={activeWorkspace?.name}
        workspaceInstructions={activeWorkspace?.instructions}
        pinnedMemories={activePinnedMemoryTexts}
        screenStream={screenStream}
        enabledFiles={enabledSavedFiles}
        historyMessages={activeThread?.messages ?? []}
        onRecordTurn={handleRecordVoiceTurn}
      />

      {/* Prezi-Style Spatial Slide Studio */}
      <PreziStudioModal
        isOpen={preziOpen}
        onClose={() => setPreziOpen(false)}
        initialDeck={activeDeck}
        brandKit={activeBrandKit}
        workspaceId={effectiveWorkspaceId}
        workspaceName={activeWorkspace?.name}
        historyItems={slidesHistory}
        onSaveHistory={handleSaveStudioItem}
        onDeleteHistory={handleDeleteStudioItem}
        onDeckChange={setActiveDeck}
        onShareDeck={(deck) =>
          void handleSharePayload({
            kind: 'slides',
            title: deck.title,
            summary: deck.subtitle || deck.overviewNote || `${deck.frames.length} topics`,
            payload: deck,
          })
        }
        onSendToDocStudio={openMarkdownInDocStudio}
        onNotify={(msg) => showToast(msg)}
      />

      {/* All-Format Document Studio (Word, PDF, Excel, CSV, HTML, Markdown, Text) */}
      <DocumentStudioModal
        isOpen={docStudioOpen}
        onClose={() => setDocStudioOpen(false)}
        initialDoc={activeStructuredDoc}
        onDocChange={setActiveStructuredDoc}
        brandKit={activeBrandKit}
        workspaceId={effectiveWorkspaceId}
        workspaceName={activeWorkspace?.name}
        historyItems={docsHistory}
        onSaveHistory={handleSaveStudioItem}
        onDeleteHistory={handleDeleteStudioItem}
        onSaveToGoogleDocs={(title, content) =>
          setPendingWsAction({ kind: 'create_doc', title, content })
        }
        onConvertToPreziSlides={(title, sourceText) => {
          deactivateCompetingActivities('prezi');
          generatePreziFromSource({ title, sourceText });
        }}
        onShare={(docData) =>
          void handleSharePayload({
            kind: 'document',
            title: docData.title,
            summary: docData.summary || docData.subtitle || '',
            payload: docData,
          })
        }
        onNotify={(msg) => showToast(msg)}
      />

      {/* Live Meeting & Lecture Co-Pilot */}
      <MeetingCopilotModal
        isOpen={meetingCopilotOpen}
        onClose={() => setMeetingCopilotOpen(false)}
        initialMeeting={activeMeeting}
        onMeetingChange={setActiveMeeting}
        brandKit={activeBrandKit}
        workspaceId={effectiveWorkspaceId}
        workspaceName={activeWorkspace?.name}
        workspaceInstructions={activeWorkspace?.instructions}
        historyItems={meetingsHistory}
        onSaveHistory={handleSaveStudioItem}
        onDeleteHistory={handleDeleteStudioItem}
        onRequestMutation={(action) => setPendingWsAction(action)}
        onConvertToPreziSlides={(title, sourceText) => {
          deactivateCompetingActivities('prezi');
          generatePreziFromSource({ title, sourceText });
        }}
        onCreateReminder={(title, note, sourceId) =>
          handleAddReminder({
            title,
            note,
            dueAtMs: Date.now() + 3_600_000,
            sourceKind: 'meeting',
            sourceId,
          })
        }
        onSendToDocStudio={openMarkdownInDocStudio}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Deep Multi-Source Research Dossier Builder */}
      <ResearchDossierModal
        isOpen={researchDossierOpen}
        onClose={() => setResearchDossierOpen(false)}
        initialDossier={activeDossier}
        onDossierChange={setActiveDossier}
        brandKit={activeBrandKit}
        workspaceId={effectiveWorkspaceId}
        workspaceName={activeWorkspace?.name}
        historyItems={researchHistory}
        onSaveHistory={handleSaveStudioItem}
        onDeleteHistory={handleDeleteStudioItem}
        onOpenInDocumentStudio={(docData) => {
          deactivateCompetingActivities('doc_studio');
          setActiveStructuredDoc(docData);
          setDocStudioOpen(true);
        }}
        onConvertToPreziSlides={(title, sourceText) => {
          deactivateCompetingActivities('prezi');
          generatePreziFromSource({ title, sourceText });
        }}
        onSaveToGoogleDocs={(title, content) =>
          setPendingWsAction({ kind: 'create_doc', title, content })
        }
        onShare={(dossier) =>
          void handleSharePayload({
            kind: 'research',
            title: dossier.topic,
            summary: dossier.executiveSummary || '',
            payload: dossier,
          })
        }
        onNotify={(msg) => showToast(msg)}
      />

      {/* Full-Display Onenu Studio Hub */}
      <OnenuStudioHubModal
        isOpen={studioHubOpen}
        onClose={() => setStudioHubOpen(false)}
        items={studioHistory}
        onLaunchStudio={handleCreateStudioByKind}
        onOpenLibrary={() => {
          deactivateCompetingActivities('library');
          setLibraryOpen(true);
        }}
        onOpenItem={handleOpenStudioHistoryItem}
        onDownloadItem={(item) => void handleDownloadStudioItem(item)}
        onShareItem={handleShareStudioItem}
        onDeleteItem={handleDeleteStudioItem}
      />

      {/* Unified Searchable Studio Library */}
      <StudioLibraryModal
        isOpen={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        items={studioHistory}
        onOpenItem={handleOpenStudioHistoryItem}
        onDownloadItem={(item) => void handleDownloadStudioItem(item)}
        onDeleteItem={handleDeleteStudioItem}
        onDuplicateItem={handleDuplicateStudioItem}
        onUpdateTags={handleUpdateStudioTags}
        onShareItem={handleShareStudioItem}
        onCreateNew={handleCreateStudioByKind}
      />

      {/* Gentle Check-Ins & Follow-Ups Drawer */}
      <RemindersDrawer
        isOpen={remindersOpen}
        onClose={() => closeSidebarPage('reminders')}
        onBack={() => goBackSidebarPage('reminders')}
        reminders={reminders}
        onAddReminder={handleAddReminder}
        onToggleDone={handleToggleReminderDone}
        onSnooze={handleSnoozeReminder}
        onDelete={handleDeleteReminder}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Per-Workspace Project Task Checklist Modal */}
      <WorkspaceTasksModal
        isOpen={tasksOpen}
        onClose={() => closeSidebarPage('tasks')}
        onBack={() => goBackSidebarPage('tasks')}
        tasks={workspaceTasks}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onAddTask={handleAddWorkspaceTask}
        onToggleTask={handleToggleWorkspaceTask}
        onDeleteTask={handleDeleteWorkspaceTask}
        onFocusTaskInChat={(task, wsName) => {
          if (task.workspaceId && task.workspaceId !== activeWorkspaceId) {
            setActiveWorkspaceId(task.workspaceId);
          }
          setActiveThreadId(null);
          setDraft(`Let's focus on finishing "${task.title}" in ${wsName}. Help me take the first concrete step.`);
          setTimeout(() => textareaRef.current?.focus(), 60);
        }}
      />

      {/* Morning & Daily Focus Briefing Modal */}
      <DailyBriefingModal
        isOpen={briefingOpen}
        onClose={() => closeSidebarPage('briefing')}
        onBack={() => goBackSidebarPage('briefing')}
        userName={userFirstName}
        workspaceName={activeWorkspace?.name}
        workspaceTasks={workspaceTasks}
        reminders={reminders}
        memories={memories}
        recentTopics={threads.slice(0, 6).map((t) => t.title)}
        onStartFocusInChat={(prompt) => sendMessage(prompt, [])}
      />

      {/* Inline Shareable Link Dialog */}
      {shareLinkDialog && (
        <div
          className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Shareable read-only link"
          onClick={() => setShareLinkDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Read-only link ready
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[300px]">
                  {shareLinkDialog.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareLinkDialog(null)}
                aria-label="Close share dialog"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Anyone with this link can view this snapshot without signing in. It contains no account email or private notes.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareLinkDialog.url}
                onFocus={(e) => e.target.select()}
                className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090D14] text-xs font-mono text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(shareLinkDialog.url)
                    .then(() => {
                      setShareCopied(true);
                      showToast('Link copied');
                    })
                    .catch(() => {
                      // user can select and copy directly
                    });
                }}
                className="h-9 px-3.5 rounded-xl bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{shareCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Preview Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewImage.previewUrl}
            alt={previewImage.label}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-[92vw] rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
