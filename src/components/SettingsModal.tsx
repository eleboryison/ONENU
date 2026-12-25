import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { PRIMARY_BYOK_PROVIDERS, PROVIDER_KEY_URLS } from '../utils/byok';
import {
  VOICE_PERSONAS,
  getSavedVoicePersonaId,
  saveVoicePersonaId,
  type VoicePersonaId,
} from '../utils/geminiVoice';
import {
  clearQuietMemory,
  loadQuietMemory,
  setQuietMemoryEnabled,
  type QuietMemoryProfile,
} from '../utils/quietMemory';
import { auth } from '../firebase';
import { loadCreatorProfile, saveCreatorProfile } from '../services/cloudSync';
import { PWAInstallButton } from './PWAInstallButton';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { ProviderInfo } from '../types/chat';
import {
  CREATOR_ADMIN_EMAIL,
  DEFAULT_CREATOR_PROFILE,
  type CreatorLiveSummary,
  type CreatorProfile,
} from '../types/creator';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  providers: ProviderInfo[];
  selectedProviderId: string;
  onSelectProvider: (id: string) => void;
  userApiKeys?: Record<string, string>;
  onSaveUserApiKey?: (providerId: string, key: string) => void;
  onRemoveUserApiKey?: (providerId: string) => void;
  isDark: boolean;
  onSetTheme: (dark: boolean) => void;
  enterToSend: boolean;
  onToggleEnterToSend: () => void;
  defaultWebSearch: boolean;
  onToggleDefaultWebSearch: () => void;
  threadCount: number;
  onExportChats: () => void;
  onClearAllChats: () => void;
  customInstructions: string;
  onChangeCustomInstructions: (value: string) => void;
  userName?: string | null;
  userEmail?: string | null;
  userPhotoUrl?: string | null;
  onSignOut: () => void;
  syncStatus?: 'synced' | 'syncing' | 'error';
  initialSection?: 'api-keys' | 'voice' | 'memory' | null;
  voicePersonaId?: VoicePersonaId;
  onChangeVoicePersona?: (id: VoicePersonaId) => void;
  onQuietMemoryChange?: (profile: QuietMemoryProfile) => void;
}

const PERSONA_PRESETS: Array<{ label: string; value: string }> = [
  {
    label: 'Insightful & Natural',
    value:
      'Speak with natural warmth, vivid relatable intuition, and deep first-principles insight. Be enjoyable to read with tasteful wit.',
  },
  {
    label: 'Deep Strategist',
    value:
      'Analyze challenges through root causes, second-order effects, and high-leverage moves. Deliver piercing synthesis and strategic clarity.',
  },
  {
    label: 'Witty & Playful',
    value:
      'Infuse answers with clever wit, sharp banter, and relatable humor while keeping the substance rich, accurate, and deeply helpful.',
  },
  {
    label: 'Senior Engineer',
    value:
      'Act as a principal software architect. Deliver pragmatic, edge-case resilient solutions, high-signal architecture, and clean code.',
  },
  {
    label: 'Concise Executive',
    value:
      'Lead with the bottom line. Provide crisp, high-signal summaries optimized for decision-making without superficial filler.',
  },
];

function capabilitySummary(p: ProviderInfo): string {
  const parts: string[] = [];
  if (p.supportsWeb) parts.push('Web');
  if (p.supportsVision) parts.push('Screen');
  if (parts.length === 0) parts.push('Text');
  return parts.join(' · ');
}

export function SettingsModal({
  isOpen,
  onClose,
  onBack,
  providers,
  selectedProviderId,
  onSelectProvider,
  userApiKeys = {},
  onSaveUserApiKey,
  onRemoveUserApiKey,
  isDark,
  onSetTheme,
  enterToSend,
  onToggleEnterToSend,
  defaultWebSearch,
  onToggleDefaultWebSearch,
  threadCount,
  onExportChats,
  onClearAllChats,
  customInstructions,
  onChangeCustomInstructions,
  userName,
  userEmail,
  userPhotoUrl,
  onSignOut,
  syncStatus = 'synced',
  initialSection = null,
  voicePersonaId: controlledVoicePersonaId,
  onChangeVoicePersona,
  onQuietMemoryChange,
}: SettingsModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [moreProvidersOpen, setMoreProvidersOpen] = useState(false);
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});
  const [localVoicePersona, setLocalVoicePersona] = useState<VoicePersonaId>(() =>
    getSavedVoicePersonaId()
  );
  const [quietMem, setQuietMem] = useState<QuietMemoryProfile>(() => loadQuietMemory());
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorSummary, setCreatorSummary] = useState<CreatorLiveSummary | null>(null);
  const [creatorDraft, setCreatorDraft] = useState<CreatorProfile>(DEFAULT_CREATOR_PROFILE);
  const [creatorSaving, setCreatorSaving] = useState(false);
  const [creatorNotice, setCreatorNotice] = useState<string | null>(null);
  const { isInstalled } = usePWAInstall();

  const activeVoicePersonaId = controlledVoicePersonaId ?? localVoicePersona;

  const isCreatorAdmin =
    Boolean(userEmail) && userEmail!.trim().toLowerCase() === CREATOR_ADMIN_EMAIL;

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      setConfirmClearMemory(false);
      setCreatorNotice(null);
      return;
    }
    setQuietMem(loadQuietMemory());
    setKeyDrafts((prev) => ({
      ...prev,
      gemini: prev.gemini ?? userApiKeys.gemini ?? '',
      groq: prev.groq ?? userApiKeys.groq ?? '',
    }));
    if (initialSection === 'api-keys') {
      setModelsOpen(true);
    } else if (initialSection === 'voice') {
      setVoiceOpen(true);
    } else if (initialSection === 'memory') {
      setMemoryOpen(true);
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, initialSection, onClose]);

  const handleTestProviderKey = async (providerId: string, keyToTest: string) => {
    const clean = keyToTest.trim();
    if (!clean || testingProviderId) return;
    setTestingProviderId(providerId);
    setTestResults((prev) => {
      const next = { ...prev };
      delete next[providerId];
      return next;
    });
    try {
      const res = await fetch('/api/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId, apiKey: clean }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        latencyMs?: number;
      };
      if (res.ok && json.ok) {
        setTestResults((prev) => ({
          ...prev,
          [providerId]: {
            ok: true,
            message: json.latencyMs
              ? `Connected (${json.latencyMs} ms)`
              : json.message || 'Connected',
          },
        }));
      } else {
        setTestResults((prev) => ({
          ...prev,
          [providerId]: {
            ok: false,
            message: json.error || 'Key check failed',
          },
        }));
      }
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: false,
          message: 'Could not reach verification endpoint',
        },
      }));
    } finally {
      setTestingProviderId(null);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadLiveCreator = async () => {
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/creator-summary', { headers });
        if (res.ok) {
          const json = (await res.json()) as { creator?: CreatorLiveSummary };
          if (!cancelled && json.creator) {
            setCreatorSummary(json.creator);
          }
        }
      } catch {
        // leave default fallback silently
      }

      if (isCreatorAdmin) {
        try {
          const fsProfile = await loadCreatorProfile();
          if (!cancelled && fsProfile) {
            setCreatorDraft(fsProfile);
          }
        } catch {
          // keep default baseline if not yet initialized in Firestore
        }
      }
    };

    loadLiveCreator();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isCreatorAdmin]);

  const handleSaveCreatorProfile = async () => {
    if (!isCreatorAdmin || creatorSaving) return;
    setCreatorSaving(true);
    setCreatorNotice(null);
    try {
      await saveCreatorProfile(creatorDraft);
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        const res = await fetch('/api/creator-profile/refresh', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = (await res.json()) as { creator?: CreatorLiveSummary };
          if (json.creator) setCreatorSummary(json.creator);
        }
      }
      setCreatorNotice('Live creator profile saved and synced to ONENU.');
    } catch {
      setCreatorNotice('Could not save creator profile right now.');
    } finally {
      setCreatorSaving(false);
    }
  };

  const handleRefreshGitHubOnly = async () => {
    if (!isCreatorAdmin || creatorSaving) return;
    setCreatorSaving(true);
    setCreatorNotice(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        const res = await fetch('/api/creator-profile/refresh', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = (await res.json()) as { creator?: CreatorLiveSummary };
          if (json.creator) setCreatorSummary(json.creator);
          setCreatorNotice('Refreshed live GitHub and cloud profile sources.');
        }
      }
    } catch {
      setCreatorNotice('Could not refresh live sources right now.');
    } finally {
      setCreatorSaving(false);
    }
  };

  if (!isOpen) return null;

  const connected = providers.filter((p) => p.configured);
  const selectedProvider =
    providers.find((p) => p.id === selectedProviderId) ??
    connected[0] ??
    providers[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-300/90 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 h-14 border-b border-slate-200/95 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack ?? onClose}
              aria-label="Back"
              className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <h2
              id="settings-modal-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scroll-thin p-5 space-y-5 pb-safe">
          {/* Account */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Account
            </h3>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-300/85 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#131922] px-3.5 py-3">
              <div className="flex items-center gap-3 min-w-0">
                {userPhotoUrl ? (
                  <img
                    src={userPhotoUrl}
                    alt={userName || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-300 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full shrink-0 bg-[#0F52BA]/14 dark:bg-[#60A5FA]/15 text-[#0B47A9] dark:text-[#93C5FD] flex items-center justify-center text-sm font-semibold">
                    {(userName || userEmail || 'O').trim().charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-slate-950 dark:text-slate-100 truncate">
                    {userName || 'Google Account'}
                  </div>
                  {userEmail && (
                    <div className="text-xs text-slate-700 dark:text-slate-400 truncate">
                      {userEmail}
                    </div>
                  )}
                  <div className="text-[11.5px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {syncStatus === 'syncing'
                      ? 'Syncing across devices…'
                      : syncStatus === 'error'
                        ? 'Cloud sync paused — retrying shortly'
                        : 'Synced across devices'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#161D27] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300 dark:hover:bg-red-950/40 dark:hover:text-red-400 dark:hover:border-red-900/60 transition-colors shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </section>

          {/* Collapsible Executive BYOK API Keys Panel */}
          <section className="pt-4 border-t border-slate-200/90 dark:border-slate-800/90 space-y-3">
            <button
              type="button"
              onClick={() => setModelsOpen((prev) => !prev)}
              aria-expanded={modelsOpen}
              className="w-full flex items-center justify-between gap-3 text-left py-1 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/40 -mx-1.5 px-1.5 transition-colors"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  API Keys &amp; Providers
                </h3>
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {connected.length > 0
                    ? `Active: ${selectedProvider?.name || 'Gemini'} · ${connected.length} connected on this device`
                    : 'Not connected yet — add your own free API key'}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                  modelsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {modelsOpen && (
              <div className="space-y-3 pt-1">
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Keys stay strictly in this browser&apos;s local storage and are never sent to a shared database.
                  {connected.length > 1 && ' Multiple saved keys automatically fail over if one hits a rate limit.'}
                </p>

                {/* Primary / Active Provider Selector */}
                {connected.length > 0 && (
                  <label className="block space-y-1">
                    <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Primary provider
                    </span>
                    <select
                      value={selectedProviderId}
                      onChange={(e) => onSelectProvider(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-300/90 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#131922] px-3 text-[13px] font-medium text-slate-950 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]"
                    >
                      {connected.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.modelLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* First Two Providers (Google Gemini & Groq) — Expanded & Immediately Visible */}
                <div className="space-y-2.5">
                  {PRIMARY_BYOK_PROVIDERS.slice(0, 2).map((meta) => {
                    const savedKey = userApiKeys[meta.id] || '';
                    const draftVal = keyDrafts[meta.id] ?? savedKey;
                    const isConnected = Boolean(savedKey.trim());
                    const isRevealed = Boolean(revealedKeys[meta.id]);
                    const testState = testResults[meta.id];
                    const isTesting = testingProviderId === meta.id;
                    return (
                      <div
                        key={meta.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8FC] dark:bg-[#0D1219] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                isConnected ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span className="text-[13.5px] font-semibold text-slate-950 dark:text-slate-100 truncate">
                              {meta.label}
                            </span>
                          </div>
                          <span className="text-[11.5px] text-slate-500 dark:text-slate-400 shrink-0">
                            {isConnected ? 'Connected' : meta.badge}
                          </span>
                        </div>

                        <div className="relative flex items-center">
                          <input
                            type={isRevealed ? 'text' : 'password'}
                            value={draftVal}
                            onChange={(e) =>
                              setKeyDrafts((prev) => ({ ...prev, [meta.id]: e.target.value }))
                            }
                            placeholder={meta.placeholder}
                            aria-label={`${meta.label} API key`}
                            autoComplete="off"
                            className="w-full min-h-[38px] pl-3 pr-9 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-950 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#0F52BA]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedKeys((prev) => ({ ...prev, [meta.id]: !prev[meta.id] }))
                            }
                            aria-label={isRevealed ? 'Hide key' : 'Show key'}
                            className="absolute right-2 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <a
                            href={meta.getKeyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0B47A9] dark:text-[#93C5FD] hover:underline"
                          >
                            <span>Get key</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>

                          <div className="flex items-center gap-1.5">
                            {isConnected && (
                              <button
                                type="button"
                                onClick={() => {
                                  onRemoveUserApiKey?.(meta.id);
                                  setKeyDrafts((prev) => ({ ...prev, [meta.id]: '' }));
                                  setTestResults((prev) => {
                                    const next = { ...prev };
                                    delete next[meta.id];
                                    return next;
                                  });
                                }}
                                className="min-h-[30px] px-2.5 rounded-lg border border-slate-300/90 dark:border-slate-700 text-[11.5px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                              >
                                Remove
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!draftVal.trim() || isTesting}
                              onClick={() => void handleTestProviderKey(meta.id, draftVal)}
                              className="min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#161D27] text-[11.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                            >
                              {isTesting && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Test</span>
                            </button>
                            <button
                              type="button"
                              disabled={!draftVal.trim()}
                              onClick={() => {
                                const trimmed = draftVal.trim();
                                if (!trimmed) return;
                                onSaveUserApiKey?.(meta.id, trimmed);
                                if (connected.length === 0) {
                                  onSelectProvider(meta.id);
                                }
                                setTestResults((prev) => ({
                                  ...prev,
                                  [meta.id]: { ok: true, message: 'Saved on this device' },
                                }));
                              }}
                              className="min-h-[30px] px-3 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-[11.5px] font-semibold disabled:opacity-50 transition-colors"
                            >
                              Save
                            </button>
                          </div>
                        </div>

                        {testState && (
                          <p
                            className={`text-[11.5px] font-medium ${
                              testState.ok
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {testState.message}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Collapsible Remaining API Key Slots (OpenRouter, Mistral AI, OpenAI, Anthropic, etc.) */}
                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setMoreProvidersOpen((prev) => !prev)}
                    aria-expanded={moreProvidersOpen}
                    className="w-full flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 py-1.5 px-1 rounded-lg hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span>Other providers (OpenRouter, Mistral, OpenAI, Anthropic)</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                        moreProvidersOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {moreProvidersOpen && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden bg-white dark:bg-[#131922]">
                      {PRIMARY_BYOK_PROVIDERS.slice(2).map((meta) => {
                        const savedKey = userApiKeys[meta.id] || '';
                        const draftVal = keyDrafts[meta.id] ?? savedKey;
                        const isConnected = Boolean(savedKey.trim());
                        const isExpanded = editingProviderId === meta.id;
                        const isRevealed = Boolean(revealedKeys[meta.id]);
                        const testState = testResults[meta.id];
                        const isTesting = testingProviderId === meta.id;
                        return (
                          <div key={meta.id} className="transition-colors">
                            <button
                              type="button"
                              onClick={() => {
                                if (isExpanded) {
                                  setEditingProviderId(null);
                                } else {
                                  setEditingProviderId(meta.id);
                                  setKeyDrafts((prev) => ({
                                    ...prev,
                                    [meta.id]: prev[meta.id] ?? savedKey,
                                  }));
                                }
                              }}
                              className="w-full min-h-[48px] px-3.5 py-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/45 transition-colors"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      isConnected ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                                    }`}
                                  />
                                  <span className="text-[13px] font-semibold text-slate-950 dark:text-slate-100 truncate">
                                    {meta.label}
                                  </span>
                                </div>
                                <div className="text-[11.5px] text-slate-500 dark:text-slate-400 pl-4 mt-0.5 truncate">
                                  {isConnected ? 'Connected' : 'Not Set'} · {meta.badge}
                                </div>
                              </div>
                              <span className="text-xs font-medium text-[#0B47A9] dark:text-[#93C5FD] shrink-0">
                                {isExpanded ? 'Close' : isConnected ? 'Edit' : 'Add'}
                              </span>
                            </button>

                            {isExpanded && (
                              <div className="px-3.5 pb-3.5 pt-2 bg-[#F6F8FC] dark:bg-[#0D1219] border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                                <div className="relative flex items-center">
                                  <input
                                    type={isRevealed ? 'text' : 'password'}
                                    value={draftVal}
                                    onChange={(e) =>
                                      setKeyDrafts((prev) => ({
                                        ...prev,
                                        [meta.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={meta.placeholder}
                                    aria-label={`${meta.label} API key`}
                                    autoComplete="off"
                                    className="w-full min-h-[38px] pl-3 pr-9 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-950 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#0F52BA]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedKeys((prev) => ({
                                        ...prev,
                                        [meta.id]: !prev[meta.id],
                                      }))
                                    }
                                    aria-label={isRevealed ? 'Hide key' : 'Show key'}
                                    className="absolute right-2 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                                  >
                                    {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  </button>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <a
                                    href={meta.getKeyUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0B47A9] dark:text-[#93C5FD] hover:underline"
                                  >
                                    <span>Get key</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>

                                  <div className="flex items-center gap-1.5">
                                    {isConnected && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onRemoveUserApiKey?.(meta.id);
                                          setKeyDrafts((prev) => ({ ...prev, [meta.id]: '' }));
                                          setTestResults((prev) => {
                                            const next = { ...prev };
                                            delete next[meta.id];
                                            return next;
                                          });
                                        }}
                                        className="min-h-[30px] px-2.5 rounded-lg border border-slate-300/90 dark:border-slate-700 text-[11.5px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                      >
                                        Remove
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={!draftVal.trim() || isTesting}
                                      onClick={() => void handleTestProviderKey(meta.id, draftVal)}
                                      className="min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#161D27] text-[11.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                                    >
                                      {isTesting && <Loader2 className="w-3 h-3 animate-spin" />}
                                      <span>Test</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!draftVal.trim()}
                                      onClick={() => {
                                        const trimmed = draftVal.trim();
                                        if (!trimmed) return;
                                        onSaveUserApiKey?.(meta.id, trimmed);
                                        if (connected.length === 0) {
                                          onSelectProvider(meta.id);
                                        }
                                        setTestResults((prev) => ({
                                          ...prev,
                                          [meta.id]: { ok: true, message: 'Saved on this device' },
                                        }));
                                      }}
                                      className="min-h-[30px] px-3 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-[11.5px] font-semibold disabled:opacity-50 transition-colors"
                                    >
                                      Save
                                    </button>
                                  </div>
                                </div>

                                {testState && (
                                  <p
                                    className={`text-[11.5px] font-medium ${
                                      testState.ok
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-red-700 dark:text-red-400'
                                    }`}
                                  >
                                    {testState.message}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Extra Optional Providers (excluding NVIDIA NIM pre-listed slots) */}
                      {providers
                        .filter(
                          (p) =>
                            p.id !== 'nvidia' &&
                            p.id !== 'nvidia-bolt' &&
                            !PRIMARY_BYOK_PROVIDERS.some((m) => m.id === p.id)
                        )
                        .map((p) => {
                          const savedKey = userApiKeys[p.id] || '';
                          const draftVal = keyDrafts[p.id] ?? savedKey;
                          const isEditing = editingProviderId === p.id;
                          const isRevealed = Boolean(revealedKeys[p.id]);
                          const keyUrl = PROVIDER_KEY_URLS[p.id];
                          return (
                            <div key={p.id} className="px-3.5 py-2.5">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      savedKey ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                                    }`}
                                  />
                                  <span className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {p.name}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditing) {
                                      setEditingProviderId(null);
                                    } else {
                                      setEditingProviderId(p.id);
                                      setKeyDrafts((prev) => ({
                                        ...prev,
                                        [p.id]: prev[p.id] ?? savedKey,
                                      }));
                                    }
                                  }}
                                  className="text-xs font-medium text-[#0B47A9] dark:text-[#93C5FD]"
                                >
                                  {isEditing ? 'Close' : savedKey ? 'Edit' : 'Add'}
                                </button>
                              </div>
                              {isEditing && (
                                <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
                                  <div className="relative flex items-center">
                                    <input
                                      type={isRevealed ? 'text' : 'password'}
                                      value={draftVal}
                                      onChange={(e) =>
                                        setKeyDrafts((prev) => ({
                                          ...prev,
                                          [p.id]: e.target.value,
                                        }))
                                      }
                                      placeholder={`Paste ${p.shortName} key`}
                                      className="w-full min-h-[36px] pl-3 pr-9 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-950 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#0F52BA]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRevealedKeys((prev) => ({
                                          ...prev,
                                          [p.id]: !prev[p.id],
                                        }))
                                      }
                                      aria-label={isRevealed ? 'Hide key' : 'Show key'}
                                      className="absolute right-2 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                                    >
                                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    {keyUrl ? (
                                      <a
                                        href={keyUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0B47A9] dark:text-[#93C5FD] hover:underline"
                                      >
                                        <span>Get key</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    ) : <span />}
                                    <div className="flex items-center gap-1.5">
                                      {savedKey && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onRemoveUserApiKey?.(p.id);
                                            setKeyDrafts((prev) => ({ ...prev, [p.id]: '' }));
                                          }}
                                          className="min-h-[28px] px-2 rounded-lg text-[11.5px] font-medium text-red-700 dark:text-red-400"
                                        >
                                          Remove
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={!draftVal.trim()}
                                        onClick={() => {
                                          const trimmed = draftVal.trim();
                                          if (!trimmed) return;
                                          onSaveUserApiKey?.(p.id, trimmed);
                                          setEditingProviderId(null);
                                        }}
                                        className="min-h-[28px] px-3 rounded-lg bg-[#0F52BA] text-white text-[11.5px] font-semibold disabled:opacity-50"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Voice Personas */}
          <section className="pt-4 border-t border-slate-200/90 dark:border-slate-800/90 space-y-3">
            <button
              type="button"
              onClick={() => setVoiceOpen((prev) => !prev)}
              aria-expanded={voiceOpen}
              className="w-full flex items-center justify-between gap-3 text-left py-1 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/40 -mx-1.5 px-1.5 transition-colors"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA]" />
                  <span>Voice personas</span>
                </h3>
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  Selected: {VOICE_PERSONAS.find((v) => v.id === activeVoicePersonaId)?.label || 'Onenu (Default Female)'}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                  voiceOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {voiceOpen && (
              <div className="space-y-2 pt-1">
                {VOICE_PERSONAS.map((vp) => {
                  const selected = activeVoicePersonaId === vp.id;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => {
                        saveVoicePersonaId(vp.id);
                        setLocalVoicePersona(vp.id);
                        onChangeVoicePersona?.(vp.id);
                      }}
                      className={`w-full text-left rounded-xl border p-3.5 transition-all flex items-start justify-between gap-3 ${
                        selected
                          ? 'border-[#0F52BA]/60 bg-[#0F52BA]/8 dark:border-[#60A5FA]/50 dark:bg-[#60A5FA]/12'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <span
                          className={`block text-[13.5px] font-semibold ${
                            selected
                              ? 'text-[#0B47A9] dark:text-[#93C5FD]'
                              : 'text-slate-950 dark:text-slate-100'
                          }`}
                        >
                          {vp.label}
                        </span>
                        <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {vp.description}
                        </p>
                      </div>
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'border-[#0F52BA] bg-[#0F52BA] dark:border-[#60A5FA] dark:bg-[#2563EB] text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F141B]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Quiet Background Memory */}
          <section className="pt-4 border-t border-slate-200/90 dark:border-slate-800/90 space-y-3">
            <button
              type="button"
              onClick={() => setMemoryOpen((prev) => !prev)}
              aria-expanded={memoryOpen}
              className="w-full flex items-center justify-between gap-3 text-left py-1 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/40 -mx-1.5 px-1.5 transition-colors"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA]" />
                  <span>Quiet Memory</span>
                </h3>
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {quietMem.enabled
                    ? 'On · Keeps tone & preferences locally on this device'
                    : 'Off · Fresh context on every new chat'}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                  memoryOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {memoryOpen && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-slate-950 dark:text-slate-200">
                      Enable Quiet Memory
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Softly learns your style and goals in this browser without copying old chats.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={quietMem.enabled}
                    onClick={() => {
                      const next = setQuietMemoryEnabled(!quietMem.enabled);
                      setQuietMem(next);
                      onQuietMemoryChange?.(next);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      quietMem.enabled ? 'bg-[#0F52BA] dark:bg-[#2563EB]' : 'bg-slate-400/75 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                        quietMem.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {!confirmClearMemory ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearMemory(true)}
                    className="min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300/90 dark:border-slate-700 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Memory</span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/35 px-3 py-2">
                    <span className="text-xs text-red-700 dark:text-red-300">
                      Clear your saved background profile?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmClearMemory(false)}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cleared = clearQuietMemory();
                          setQuietMem(cleared);
                          setConfirmClearMemory(false);
                          onQuietMemoryChange?.(cleared);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Collapsible Custom Instructions & Persona */}
          <section className="pt-4 border-t border-slate-200/90 dark:border-slate-800/90 space-y-3">
            <button
              type="button"
              onClick={() => setPersonaOpen((prev) => !prev)}
              aria-expanded={personaOpen}
              className="w-full flex items-center justify-between gap-3 text-left py-1 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/40 -mx-1.5 px-1.5 transition-colors"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Custom instructions &amp; persona
                </h3>
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {customInstructions.trim()
                    ? customInstructions.trim()
                    : 'Set tone, role, language, or response style'}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                  personaOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {personaOpen && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {PERSONA_PRESETS.map((preset) => {
                    const active = customInstructions.trim() === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onChangeCustomInstructions(preset.value)}
                        className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'border-[#0F52BA]/45 bg-[#0F52BA]/12 text-[#0B47A9] dark:border-[#60A5FA]/40 dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                            : 'border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-800 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={4}
                  maxLength={2000}
                  value={customInstructions}
                  onChange={(e) => onChangeCustomInstructions(e.target.value)}
                  placeholder="Tell ONENU how to respond — e.g. preferred tone, role, formatting, or language."
                  aria-label="Custom instructions for ONENU"
                  className="w-full rounded-xl border border-slate-300/90 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#131922] px-3 py-2.5 text-[13.5px] leading-relaxed text-slate-950 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0F52BA]/70 dark:focus:border-[#60A5FA]/60 resize-y"
                />

                <div className="flex items-center justify-between text-[11.5px] text-slate-600 dark:text-slate-400">
                  <span>{customInstructions.length} / 2000</span>
                  {customInstructions.trim() && (
                    <button
                      type="button"
                      onClick={() => onChangeCustomInstructions('')}
                      className="font-medium text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                    >
                      Clear instructions
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Chat Preferences */}
          <section className="space-y-3 pt-4 border-t border-slate-200/90 dark:border-slate-800/90">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Chat preferences
            </h3>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-slate-950 dark:text-slate-200">
                  Web search on by default
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Start ONENU with live internet search enabled
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={defaultWebSearch}
                onClick={onToggleDefaultWebSearch}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  defaultWebSearch ? 'bg-[#0F52BA] dark:bg-[#2563EB]' : 'bg-slate-400/75 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                    defaultWebSearch ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-slate-950 dark:text-slate-200">
                  Press Enter to send
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Turn off to use Enter for new lines
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enterToSend}
                onClick={onToggleEnterToSend}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  enterToSend ? 'bg-[#0F52BA] dark:bg-[#2563EB]' : 'bg-slate-400/75 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                    enterToSend ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Appearance */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200/90 dark:border-slate-800/90">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Appearance
            </h3>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFF3F8] dark:bg-[#131922] border border-slate-300/80 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onSetTheme(false)}
                className={`min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg text-[13.5px] font-medium transition-colors ${
                  !isDark
                    ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200/80'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme(true)}
                className={`min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg text-[13.5px] font-medium transition-colors ${
                  isDark
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          {/* Install App */}
          {!isInstalled && (
            <section className="space-y-2.5 pt-4 border-t border-slate-200/90 dark:border-slate-800/90">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                    Install app
                  </h3>
                  <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Add ONENU to your Android, iPhone, or desktop home screen.
                  </p>
                </div>
                <PWAInstallButton variant="settings" />
              </div>
            </section>
          )}

          {/* Local History */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200/90 dark:border-slate-800/90">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Chat history
                </h3>
                <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {threadCount === 0
                    ? 'No saved conversations yet.'
                    : `${threadCount} ${threadCount === 1 ? 'conversation' : 'conversations'} synced to your account.`}
                </p>
              </div>
              {threadCount > 0 && !confirmClear && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onExportChats}
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-300/90 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-300/90 dark:border-slate-700 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              )}
            </div>
            {confirmClear && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/35 px-3.5 py-2.5">
                <span className="text-[13px] text-red-700 dark:text-red-300">
                  Delete all saved chats?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[34px] px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllChats();
                      setConfirmClear(false);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-red-600 text-white hover:bg-red-700 text-xs font-medium transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Creator-Only Live Profile Editor */}
          {isCreatorAdmin && (
            <section className="pt-4 border-t border-slate-100 dark:border-slate-800/90 space-y-3">
              <button
                type="button"
                onClick={() => setCreatorOpen((prev) => !prev)}
                aria-expanded={creatorOpen}
                className="w-full flex items-center justify-between gap-3 text-left py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-1.5 px-1.5 transition-colors"
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Creator profile (live)
                  </h3>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    Update what ONENU shares about you across every conversation
                  </p>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                    creatorOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {creatorOpen && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Full name
                      </span>
                      <input
                        type="text"
                        maxLength={120}
                        value={creatorDraft.fullName}
                        onChange={(e) =>
                          setCreatorDraft((prev) => ({ ...prev, fullName: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Preferred address
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={creatorDraft.preferredName}
                        onChange={(e) =>
                          setCreatorDraft((prev) => ({ ...prev, preferredName: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Headline
                    </span>
                    <input
                      type="text"
                      maxLength={180}
                      value={creatorDraft.headline}
                      onChange={(e) =>
                        setCreatorDraft((prev) => ({ ...prev, headline: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Current role
                      </span>
                      <input
                        type="text"
                        maxLength={160}
                        value={creatorDraft.role}
                        onChange={(e) =>
                          setCreatorDraft((prev) => ({ ...prev, role: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Location
                      </span>
                      <input
                        type="text"
                        maxLength={120}
                        value={creatorDraft.location}
                        onChange={(e) =>
                          setCreatorDraft((prev) => ({ ...prev, location: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Institution / Foundation
                    </span>
                    <input
                      type="text"
                      maxLength={200}
                      value={creatorDraft.institution}
                      onChange={(e) =>
                        setCreatorDraft((prev) => ({ ...prev, institution: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Live GitHub username
                      </span>
                      <input
                        type="text"
                        maxLength={39}
                        value={creatorDraft.githubUsername}
                        onChange={(e) =>
                          setCreatorDraft((prev) => ({ ...prev, githubUsername: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Public website / link
                      </span>
                      <input
                        type="url"
                        maxLength={240}
                        value={creatorDraft.websiteUrl || ''}
                        onChange={(e) =>
                          setCreatorDraft((prev) => ({ ...prev, websiteUrl: e.target.value }))
                        }
                        placeholder="https://..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Current bio &amp; domain focus
                    </span>
                    <textarea
                      rows={3}
                      maxLength={3000}
                      value={creatorDraft.bio}
                      onChange={(e) =>
                        setCreatorDraft((prev) => ({ ...prev, bio: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60 resize-y"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Current projects &amp; writing
                    </span>
                    <textarea
                      rows={3}
                      maxLength={3000}
                      value={creatorDraft.projectsSummary}
                      onChange={(e) =>
                        setCreatorDraft((prev) => ({ ...prev, projectsSummary: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 py-2 text-[13px] leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60 resize-y"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleRefreshGitHubOnly}
                      disabled={creatorSaving}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${creatorSaving ? 'animate-spin' : ''}`} />
                      <span>Sync live GitHub</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveCreatorProfile}
                      disabled={creatorSaving}
                      className="min-h-[36px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{creatorSaving ? 'Saving…' : 'Save live profile'}</span>
                    </button>
                  </div>

                  {creatorNotice && (
                    <p className="text-[12px] text-[#0F52BA] dark:text-[#93C5FD]">
                      {creatorNotice}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
