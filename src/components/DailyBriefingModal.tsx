import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getSavedUserApiKeys } from '../utils/byok';
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  RefreshCw,
  Square,
  Sunrise,
  Volume2,
  X,
} from 'lucide-react';
import type { PinnedMemory, ReminderItem, WorkspaceTask } from '../types/chat';
import { listRecentEmails, listUpcomingEvents } from '../services/workspace';
import { getWorkspaceAccessToken } from '../firebase';
import {
  getSavedGeminiVoice,
  playGeminiSpeech,
  stopGeminiSpeech,
  stripMarkdownForSpeech,
  unlockGeminiAudio,
} from '../utils/geminiVoice';
import { MarkdownContent } from './MarkdownContent';

interface DailyBriefingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  userName?: string | null;
  workspaceName?: string;
  workspaceTasks: WorkspaceTask[];
  reminders: ReminderItem[];
  memories: PinnedMemory[];
  recentTopics: string[];
  onStartFocusInChat: (prompt: string) => void;
}

export function DailyBriefingModal({
  isOpen,
  onClose,
  onBack,
  userName,
  workspaceName,
  workspaceTasks,
  reminders,
  memories,
  recentTopics,
  onStartFocusInChat,
}: DailyBriefingModalProps) {
  const [content, setContent] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingSpeech, setIsLoadingSpeech] = useState(false);
  const [includeWorkspaceContext, setIncludeWorkspaceContext] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const hasAutoLoadedRef = useRef(false);

  const generateBriefing = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setContent('');
    setError(null);
    setIsStreaming(true);

    let calendarEvents: string[] = [];
    let recentEmails: string[] = [];
    const hasWs = Boolean(getWorkspaceAccessToken());
    setIncludeWorkspaceContext(hasWs);

    if (hasWs) {
      const [evRes, mailRes] = await Promise.allSettled([
        listUpcomingEvents(),
        listRecentEmails(),
      ]);
      if (evRes.status === 'fulfilled') {
        calendarEvents = evRes.value
          .slice(0, 6)
          .map((e) => `${e.summary}${e.start ? ` (${e.start})` : ''}`);
      }
      if (mailRes.status === 'fulfilled') {
        recentEmails = mailRes.value
          .slice(0, 5)
          .map((m) => `${m.subject} — from ${m.from}`);
      }
    }

    let pendingReveal = '';
    let readerDone = false;
    let resolveWaiter: (() => void) | null = null;
    const waitRevealDone = new Promise<void>((resolve) => {
      resolveWaiter = resolve;
    });

    const revealTimer = window.setInterval(() => {
      if (controller.signal.aborted) {
        window.clearInterval(revealTimer);
        resolveWaiter?.();
        return;
      }
      if (pendingReveal.length > 0) {
        const backlog = pendingReveal.length;
        let step = backlog > 200 ? Math.ceil(backlog / 10) : backlog > 60 ? 7 : 3;
        if (backlog > step + 2 && backlog < 140) {
          const spaceIdx = pendingReveal.indexOf(' ', step);
          if (spaceIdx !== -1 && spaceIdx <= step + 6) {
            step = spaceIdx + 1;
          }
        }
        const slice = pendingReveal.slice(0, step);
        pendingReveal = pendingReveal.slice(step);
        setContent((prev) => prev + slice);
      } else if (readerDone) {
        window.clearInterval(revealTimer);
        resolveWaiter?.();
      }
    }, 18);

    try {
      const res = await fetch('/api/studio/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          userName: userName || '',
          workspaceName: workspaceName || '',
          workspaceTasks: workspaceTasks
            .filter((t) => !t.done)
            .slice(0, 10)
            .map((t) => t.title),
          reminders: reminders
            .filter((r) => r.status !== 'done')
            .slice(0, 8)
            .map((r) => r.title),
          memories: memories.slice(0, 8).map((m) => m.fact),
          recentTopics: recentTopics.slice(0, 6),
          calendarEvents,
          recentEmails,
          userApiKeys: getSavedUserApiKeys(),
          userTime: new Date().toLocaleString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error('Could not load your daily briefing.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          const line = part.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          try {
            const evt = JSON.parse(raw) as { type?: string; text?: string; message?: string };
            if (evt.type === 'token' && evt.text) {
              pendingReveal += evt.text;
            } else if (evt.type === 'error' && evt.message) {
              setError(evt.message);
            }
          } catch {
            // ignore malformed event
          }
        }
      }

      readerDone = true;
      await waitRevealDone;
    } catch (err) {
      readerDone = true;
      window.clearInterval(revealTimer);
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Unable to generate your briefing.');
      }
    } finally {
      window.clearInterval(revealTimer);
      setIsStreaming(false);
    }
  }, [memories, recentTopics, reminders, userName, workspaceName, workspaceTasks]);

  useEffect(() => {
    if (!isOpen) {
      hasAutoLoadedRef.current = false;
      abortRef.current?.abort();
      stopGeminiSpeech();
      setIsSpeaking(false);
      setIsLoadingSpeech(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    if (!hasAutoLoadedRef.current) {
      hasAutoLoadedRef.current = true;
      void generateBriefing();
    }
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, generateBriefing]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopGeminiSpeech();
    };
  }, []);

  if (!isOpen) return null;

  const handleToggleAudio = async () => {
    if (isSpeaking || isLoadingSpeech) {
      stopGeminiSpeech();
      setIsSpeaking(false);
      setIsLoadingSpeech(false);
      return;
    }
    const clean = stripMarkdownForSpeech(content);
    if (!clean) return;
    unlockGeminiAudio();
    setIsLoadingSpeech(true);
    try {
      await playGeminiSpeech({
        text: clean,
        voice: getSavedGeminiVoice(),
        onStart: () => {
          setIsLoadingSpeech(false);
          setIsSpeaking(true);
        },
        onEnd: () => {
          setIsLoadingSpeech(false);
          setIsSpeaking(false);
        },
        onError: () => {
          setIsLoadingSpeech(false);
          setIsSpeaking(false);
        },
      });
    } catch {
      setIsLoadingSpeech(false);
      setIsSpeaking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-briefing-title"
    >
      <div
        className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 h-14 border-b border-slate-200 dark:border-slate-800 shrink-0">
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
            <Sunrise className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
            <h2
              id="daily-briefing-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              Daily Focus Briefing
            </h2>
            {includeWorkspaceContext && (
              <span className="text-[11px] font-medium text-[#0F52BA] dark:text-[#93C5FD] truncate hidden sm:inline">
                · Calendar &amp; Gmail synced
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily briefing"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Briefing Body */}
        <div className="flex-1 overflow-y-auto p-5 scroll-thin">
          {error ? (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : !content && isStreaming ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-[#0F52BA] dark:text-[#60A5FA]" />
              <p className="text-xs font-medium">Reviewing your tasks, reminders, and schedule…</p>
            </div>
          ) : (
            <div className="space-y-1">
              <MarkdownContent content={content} />
              {isStreaming && (
                <span
                  aria-label="ONENU is writing"
                  className="inline-block w-[3px] h-3.5 rounded-full bg-[#0F52BA] dark:bg-[#60A5FA] animate-pulse"
                />
              )}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0C1117] flex flex-wrap items-center justify-between gap-2 shrink-0 pb-safe">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!content.trim() || isStreaming}
              onClick={handleToggleAudio}
              className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {isLoadingSpeech ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSpeaking ? (
                <Square className="w-3.5 h-3.5 fill-current text-[#0F52BA] dark:text-[#60A5FA]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
              )}
              <span>{isSpeaking ? 'Stop audio' : isLoadingSpeech ? 'Loading…' : 'Listen'}</span>
            </button>
            <button
              type="button"
              disabled={isStreaming}
              onClick={() => void generateBriefing()}
              className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isStreaming ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!content.trim() || isStreaming}
            onClick={() => {
              onClose();
              onStartFocusInChat(
                `Based on my daily briefing below, help me lock in today's #1 priority and take the first step right now:\n\n${content.slice(0, 1500)}`
              );
            }}
            className="min-h-[36px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors disabled:opacity-50"
          >
            <span>Make Today&apos;s Focus</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
