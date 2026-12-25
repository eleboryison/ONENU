import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getSavedUserApiKeys } from '../utils/byok';
import {
  ArrowLeft,
  ArrowUpRight,
  BellPlus,
  Calendar,
  Check,
  Clock,
  Download,
  FileText,
  Loader2,
  Mail,
  Mic,
  MicOff,
  Presentation,
  Printer,
  Radio,
  Save,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { exportStructuredDoc } from '../services/exporters';
import type {
  MeetingDigest,
  MeetingRecord,
  StructuredDocData,
  StudioHistoryItem,
  WorkspaceBrandKit,
  WorkspaceMutationAction,
} from '../types/chat';
import { MarkdownContent } from './MarkdownContent';
import { StudioHistoryPanel } from './StudioHistoryPanel';

interface MeetingCopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMeeting?: MeetingRecord | null;
  onMeetingChange?: (meeting: MeetingRecord) => void;
  brandKit: WorkspaceBrandKit;
  workspaceId?: string;
  workspaceName?: string;
  workspaceInstructions?: string;
  historyItems: StudioHistoryItem[];
  onSaveHistory: (item: StudioHistoryItem) => void;
  onDeleteHistory: (itemId: string) => void;
  onRequestMutation: (action: WorkspaceMutationAction) => void;
  onConvertToPreziSlides: (title: string, sourceText: string) => void;
  onSendToDocStudio?: (title: string, sourceText: string) => void;
  onCreateReminder?: (title: string, note: string, sourceId: string) => void;
  onNotify?: (msg: string) => void;
}

interface SpeechRecResultItem {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { resultIndex?: number; results: ArrayLike<SpeechRecResultItem> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function MeetingCopilotModal({
  isOpen,
  onClose,
  initialMeeting,
  onMeetingChange,
  brandKit,
  workspaceId = 'general',
  workspaceName,
  workspaceInstructions,
  historyItems,
  onSaveHistory,
  onDeleteHistory,
  onRequestMutation,
  onConvertToPreziSlides,
  onSendToDocStudio,
  onCreateReminder,
  onNotify,
}: MeetingCopilotModalProps) {
  const [meetingId, setMeetingId] = useState<string>(() => initialMeeting?.id || `mtg_${Date.now()}`);
  const [meetingTitle, setMeetingTitle] = useState<string>(
    () => initialMeeting?.title || `Meeting Notes (${new Date().toLocaleDateString()})`
  );
  const [isListening, setIsListening] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState(initialMeeting?.transcript || '');
  const [interimText, setInterimText] = useState('');
  const [digest, setDigest] = useState<MeetingDigest | null>(initialMeeting?.digest || null);
  const [isDigesting, setIsDigesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(initialMeeting?.elapsedSec || 0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [polishedNotes, setPolishedNotes] = useState<string>(initialMeeting?.polishedNotes || '');
  const [isPolishing, setIsPolishing] = useState(false);
  const [rightTab, setRightTab] = useState<'digest' | 'polished'>(
    initialMeeting?.polishedNotes ? 'polished' : 'digest'
  );

  useEffect(() => {
    if (!initialMeeting) return;
    setMeetingId(initialMeeting.id);
    setMeetingTitle(initialMeeting.title);
    setFinalTranscript(initialMeeting.transcript || '');
    setDigest(initialMeeting.digest || null);
    setPolishedNotes(initialMeeting.polishedNotes || '');
    setRightTab(initialMeeting.polishedNotes ? 'polished' : 'digest');
    setElapsedSec(initialMeeting.elapsedSec || 0);
    setInterimText('');
    setError(null);
  }, [initialMeeting]);

  const recRef = useRef<SpeechRecLike | null>(null);
  const wantListeningRef = useRef(false);
  const lastDigestedLenRef = useRef(0);
  const digestAbortRef = useRef<AbortController | null>(null);
  const polishAbortRef = useRef<AbortController | null>(null);
  const recRestartTimerRef = useRef<number | null>(null);
  const speechSupported = Boolean(getSpeechRecCtor());

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    if (recRestartTimerRef.current !== null) {
      window.clearTimeout(recRestartTimerRef.current);
      recRestartTimerRef.current = null;
    }
    try {
      recRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    recRef.current = null;
  }, []);

  const syncDraftToParent = useCallback(() => {
    if (!onMeetingChange) return;
    const combinedTranscript = `${finalTranscript}${interimText}`;
    if (!combinedTranscript.trim() && !digest && !polishedNotes.trim()) return;
    const now = Date.now();
    onMeetingChange({
      id: meetingId,
      title: meetingTitle.trim() || `Meeting Notes (${new Date().toLocaleDateString()})`,
      transcript: combinedTranscript,
      elapsedSec,
      digest,
      polishedNotes: polishedNotes || undefined,
      workspaceName,
      createdAt: initialMeeting?.createdAt || now,
      updatedAt: now,
    });
  }, [
    digest,
    elapsedSec,
    finalTranscript,
    initialMeeting?.createdAt,
    interimText,
    meetingId,
    meetingTitle,
    onMeetingChange,
    polishedNotes,
    workspaceName,
  ]);

  const handleCloseModal = useCallback(() => {
    syncDraftToParent();
    stopListening();
    digestAbortRef.current?.abort();
    digestAbortRef.current = null;
    polishAbortRef.current?.abort();
    polishAbortRef.current = null;
    onClose();
  }, [onClose, stopListening, syncDraftToParent]);

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      digestAbortRef.current?.abort();
      digestAbortRef.current = null;
      polishAbortRef.current?.abort();
      polishAbortRef.current = null;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleCloseModal, isOpen, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
      digestAbortRef.current?.abort();
      polishAbortRef.current?.abort();
    };
  }, [stopListening]);

  useEffect(() => {
    if (!isListening) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isListening]);

  const persistMeeting = useCallback(
    (
      nextDigest: MeetingDigest | null,
      nextTranscript: string,
      nextTitle?: string,
      nextId?: string,
      nextElapsed?: number,
      toast?: string
    ) => {
      const id = nextId || meetingId;
      const title = (nextTitle ?? meetingTitle).trim() || `Meeting Notes (${new Date().toLocaleDateString()})`;
      const now = Date.now();
      const record: MeetingRecord = {
        id,
        title,
        transcript: nextTranscript,
        elapsedSec: nextElapsed ?? elapsedSec,
        digest: nextDigest,
        polishedNotes: polishedNotes || undefined,
        workspaceName,
        createdAt: now,
        updatedAt: now,
      };
      onSaveHistory({
        id,
        kind: 'meeting',
        title,
        summary: nextDigest?.summary || polishedNotes.slice(0, 180) || nextTranscript.slice(0, 180),
        workspaceId,
        payload: record,
        createdAt: now,
        updatedAt: now,
      });
      if (toast) onNotify?.(toast);
    },
    [elapsedSec, meetingId, meetingTitle, onNotify, onSaveHistory, polishedNotes, workspaceId, workspaceName]
  );

  const buildPolishedStructuredDoc = useCallback(
    (
      overrideTitle?: string,
      overrideDigest?: MeetingDigest | null,
      overridePolishedNotes?: string,
      overrideId?: string
    ): StructuredDocData | null => {
      const d = overrideDigest !== undefined ? overrideDigest : digest;
      const polished = (overridePolishedNotes !== undefined ? overridePolishedNotes : polishedNotes).trim();
      const title =
        (overrideTitle ?? meetingTitle).trim() || `Meeting Notes (${new Date().toLocaleDateString()})`;
      const id = overrideId || meetingId;

      if (polished) {
        const sections: StructuredDocData['sections'] = [];
        let current: StructuredDocData['sections'][number] = {
          heading: 'Summary & Notes',
          paragraphs: [],
          bullets: [],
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
              ...(current.bullets && current.bullets.length > 0 ? { bullets: current.bullets } : {}),
              ...(current.checklist && current.checklist.length > 0 ? { checklist: current.checklist } : {}),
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
            current.bullets = [...(current.bullets || []), line.replace(/^[-*•]\s+/, '').trim()];
          } else {
            current.paragraphs.push(line);
          }
        }
        flush();

        return {
          id,
          title,
          summary: d?.summary || 'Polished meeting notes prepared by ONENU.',
          workspaceName,
          brand: brandKit,
          sections:
            sections.length > 0
              ? sections
              : [{ heading: 'Meeting Notes', paragraphs: [polished] }],
          createdAt: Date.now(),
        };
      }

      if (d) {
        const sections = [
          ...(d.topics.map((topic) => ({
            heading: topic.title,
            paragraphs: [],
            bullets: topic.points,
          })) ?? []),
          ...(d.actionItems.length
            ? [
                {
                  heading: 'Action Items',
                  paragraphs: [],
                  checklist: d.actionItems.map((a) => (a.owner ? `${a.text} (${a.owner})` : a.text)),
                },
              ]
            : []),
        ];
        if (d.summary || sections.length > 0) {
          return {
            id,
            title,
            summary: d.summary || 'Structured meeting notes prepared by ONENU.',
            workspaceName,
            brand: brandKit,
            sections:
              sections.length > 0
                ? sections
                : [{ heading: 'Executive Summary', paragraphs: [d.summary] }],
            createdAt: Date.now(),
          };
        }
      }

      return null;
    },
    [brandKit, digest, meetingId, meetingTitle, polishedNotes, workspaceName]
  );

  const buildPolishedMarkdownString = useCallback(
    (polishedText: string, d: MeetingDigest | null): string => {
      if (polishedText.trim()) return polishedText.trim();
      if (!d) return '';
      const parts: string[] = [];
      if (d.summary) parts.push(`## Executive Summary\n${d.summary}`);
      if (d.topics.length) {
        parts.push(
          d.topics
            .map((t) => `## ${t.title}\n${t.points.map((p) => `- ${p}`).join('\n')}`)
            .join('\n\n')
        );
      }
      if (d.actionItems.length) {
        parts.push(
          `## Action Items\n${d.actionItems
            .map((a) => `- [ ] ${a.text}${a.owner ? ` (${a.owner})` : ''}`)
            .join('\n')}`
        );
      }
      return parts.join('\n\n');
    },
    []
  );

  const handlePolishNotes = useCallback(async (): Promise<string | null> => {
    const raw = `${finalTranscript}${interimText}`.trim();
    if (!raw || isPolishing) return polishedNotes.trim() || null;
    setError(null);
    setIsPolishing(true);
    polishAbortRef.current?.abort();
    const controller = new AbortController();
    polishAbortRef.current = controller;
    try {
      const res = await fetch('/api/studio/polish-meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          title: meetingTitle,
          transcript: raw,
          workspaceName,
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.polishedNotes) {
        throw new Error(json?.error || 'Could not polish notes right now.');
      }
      const nextPolished = String(json.polishedNotes).trim();
      setPolishedNotes(nextPolished);
      setRightTab('polished');
      const now = Date.now();
      const record: MeetingRecord = {
        id: meetingId,
        title: meetingTitle.trim() || `Meeting Notes (${new Date().toLocaleDateString()})`,
        transcript: raw,
        elapsedSec,
        digest,
        polishedNotes: nextPolished,
        workspaceName,
        createdAt: now,
        updatedAt: now,
      };
      onSaveHistory({
        id: meetingId,
        kind: 'meeting',
        title: record.title,
        summary: digest?.summary || nextPolished.slice(0, 180),
        workspaceId,
        payload: record,
        createdAt: now,
        updatedAt: now,
      });
      onNotify?.('Notes polished into a print-ready document');
      return nextPolished;
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Unable to polish notes right now.');
      }
      return null;
    } finally {
      polishAbortRef.current = null;
      setIsPolishing(false);
    }
  }, [
    digest,
    elapsedSec,
    finalTranscript,
    interimText,
    isPolishing,
    meetingId,
    meetingTitle,
    onNotify,
    onSaveHistory,
    polishedNotes,
    workspaceId,
    workspaceName,
  ]);

  const ensurePolishedExportReady = useCallback(async (): Promise<{
    polishedText: string;
    docData: StructuredDocData;
  } | null> => {
    let activePolished = polishedNotes.trim();
    if (!activePolished) {
      const hasTranscript = `${finalTranscript}${interimText}`.trim().length > 0;
      if (hasTranscript) {
        activePolished = (await handlePolishNotes()) || '';
      }
    }
    const docData = buildPolishedStructuredDoc(
      meetingTitle,
      digest,
      activePolished,
      meetingId
    );
    if (!docData) {
      setError('Polish or structure your meeting notes before exporting.');
      return null;
    }
    return { polishedText: activePolished, docData };
  }, [
    buildPolishedStructuredDoc,
    digest,
    finalTranscript,
    handlePolishNotes,
    interimText,
    meetingId,
    meetingTitle,
    polishedNotes,
  ]);

  const handlePrintPolished = async () => {
    const ready = await ensurePolishedExportReady();
    if (!ready) return;
    await exportStructuredDoc(ready.docData, 'pdf');
    onNotify?.('Downloaded print-ready PDF notes');
  };

  const handleExportWordPolished = async () => {
    const ready = await ensurePolishedExportReady();
    if (!ready) return;
    await exportStructuredDoc(ready.docData, 'docx');
    onNotify?.('Downloaded Meeting Word (.docx) notes');
  };

  const startSessionRec = useCallback(() => {
    const Ctor = getSpeechRecCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (ev) => {
        let newFinal = '';
        let newInterim = '';
        const startIdx = typeof ev.resultIndex === 'number' ? ev.resultIndex : 0;
        for (let i = startIdx; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item[0]?.transcript || '';
          if (item.isFinal) {
            newFinal += `${text.trim()} `;
          } else {
            newInterim += text;
          }
        }
        if (newFinal) {
          setFinalTranscript((prev) => `${prev}${newFinal}`);
        }
        setInterimText(newInterim);
      };
      rec.onerror = () => {
        if (!wantListeningRef.current) setIsListening(false);
      };
      rec.onend = () => {
        if (wantListeningRef.current) {
          recRestartTimerRef.current = window.setTimeout(() => {
            recRestartTimerRef.current = null;
            if (wantListeningRef.current) startSessionRec();
          }, 250);
        } else {
          setIsListening(false);
        }
      };
      recRef.current = rec;
      rec.start();
    } catch {
      wantListeningRef.current = false;
      setIsListening(false);
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      stopListening();
      return;
    }
    setError(null);
    wantListeningRef.current = true;
    setIsListening(true);
    startSessionRec();
  };

  const runDigest = useCallback(
    async (textOverride?: string) => {
      const fullText = (textOverride ?? `${finalTranscript} ${interimText}`).trim();
      if (!fullText || isDigesting) return;
      setError(null);
      setIsDigesting(true);
      lastDigestedLenRef.current = fullText.length;
      digestAbortRef.current?.abort();
      const controller = new AbortController();
      digestAbortRef.current = controller;

      try {
        const res = await fetch('/api/studio/meeting-digest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            transcript: fullText,
            workspaceName,
            workspaceInstructions,
            userApiKeys: getSavedUserApiKeys(),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.digest) {
          throw new Error(data?.error || 'Could not structure meeting notes.');
        }
        const nextDigest = data.digest as MeetingDigest;
        setDigest(nextDigest);
        persistMeeting(nextDigest, fullText);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Unable to organize notes right now.');
        }
      } finally {
        digestAbortRef.current = null;
        setIsDigesting(false);
      }
    },
    [finalTranscript, interimText, isDigesting, persistMeeting, workspaceName, workspaceInstructions]
  );

  // Automatic background digest every 45s while listening
  useEffect(() => {
    if (!isListening) return;
    const id = window.setInterval(() => {
      const len = finalTranscript.trim().length;
      if (len - lastDigestedLenRef.current >= 140) {
        void runDigest(finalTranscript);
      }
    }, 45_000);
    return () => window.clearInterval(id);
  }, [isListening, finalTranscript, runDigest]);

  if (!isOpen) return null;

  const toggleActionItem = (id: string) => {
    setDigest((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        actionItems: prev.actionItems.map((a) =>
          a.id === id ? { ...a, done: !a.done } : a
        ),
      };
      persistMeeting(updated, finalTranscript);
      return updated;
    });
  };

  const handleNewMeeting = () => {
    stopListening();
    setMeetingId(`mtg_${Date.now()}`);
    setMeetingTitle(`Meeting Notes (${new Date().toLocaleDateString()})`);
    setFinalTranscript('');
    setInterimText('');
    setDigest(null);
    setPolishedNotes('');
    setRightTab('digest');
    setElapsedSec(0);
    setError(null);
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/55 backdrop-blur-[2px] onenu-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="ONENU Meeting Notes"
      onClick={handleCloseModal}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
      >
        {/* Header */}
        <header className="h-14 px-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Back"
              className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <Radio
              className={`w-4 h-4 shrink-0 ${
                isListening ? 'text-red-500 animate-pulse' : 'text-[#0B47A9] dark:text-[#60A5FA]'
              }`}
            />
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              aria-label="Meeting title"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none truncate min-w-0 flex-1"
            />
            <span className="hidden sm:inline font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatDuration(elapsedSec)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHistoryOpen((p) => !p)}
              className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                historyOpen
                  ? 'bg-[#0F52BA]/10 text-[#0F52BA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">History</span>
              <span className="tabular-nums opacity-75">({historyItems.length})</span>
            </button>

            {(finalTranscript.trim() || digest) && (
              <button
                type="button"
                onClick={() =>
                  persistMeeting(digest, finalTranscript, meetingTitle, meetingId, elapsedSec, 'Saved meeting notes to history')
                }
                className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium"
              >
                <Save className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Save</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close meeting notes"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 flex min-h-0">
          {historyOpen && (
            <StudioHistoryPanel
              title="Meeting Notes History"
              items={historyItems}
              activeId={meetingId}
              onClose={() => setHistoryOpen(false)}
              onOpenItem={(item) => {
                const rec = item.payload as MeetingRecord;
                stopListening();
                setMeetingId(item.id);
                setMeetingTitle(rec.title || item.title);
                setFinalTranscript(rec.transcript || '');
                setInterimText('');
                setDigest(rec.digest || null);
                setPolishedNotes(rec.polishedNotes || '');
                setRightTab(rec.polishedNotes ? 'polished' : 'digest');
                setElapsedSec(rec.elapsedSec || 0);
                setHistoryOpen(false);
              }}
              onDownloadItem={async (item) => {
                const rec = item.payload as MeetingRecord;
                const docData = buildPolishedStructuredDoc(
                  rec.title || item.title,
                  rec.digest ?? null,
                  rec.polishedNotes || '',
                  item.id
                );
                if (!docData) {
                  onNotify?.('Open this session and polish notes before exporting.');
                  return;
                }
                await exportStructuredDoc(docData, 'docx');
                onNotify?.(`Downloaded ${item.title} (.docx)`);
              }}
              onDeleteItem={(id) => {
                onDeleteHistory(id);
                if (meetingId === id) handleNewMeeting();
              }}
            />
          )}

          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            {/* Controls Bar */}
            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#131922] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleListening}
                    className={`min-h-[38px] px-4 inline-flex items-center gap-2 rounded-xl text-xs font-semibold transition-colors ${
                      isListening
                        ? 'bg-red-600 hover:bg-red-500 text-white'
                        : 'bg-[#0F52BA] hover:bg-[#0D46A0] text-white'
                    }`}
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{isListening ? 'Pause listening' : 'Listen live'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => runDigest()}
                  disabled={isDigesting || (!finalTranscript.trim() && !interimText.trim())}
                  className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-45"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                  <span>{isDigesting ? 'Organizing…' : 'Structure notes now'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePolishNotes}
                  disabled={isPolishing || (!finalTranscript.trim() && !interimText.trim())}
                  title="Edit & polish raw transcript into a clean print-ready document preserving your words"
                  className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-xs font-semibold text-emerald-800 dark:text-emerald-200 disabled:opacity-45 transition-colors"
                >
                  {isPolishing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isPolishing ? 'Polishing…' : 'Edit / Polish Notes'}</span>
                </button>

                {(finalTranscript || digest || polishedNotes) && (
                  <button
                    type="button"
                    onClick={handleNewMeeting}
                    className="min-h-[34px] px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                  >
                    New session
                  </button>
                )}
              </div>

              {(digest || polishedNotes || finalTranscript.trim()) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isPolishing || isDigesting}
                    onClick={() => void handlePrintPolished()}
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isPolishing ? 'Polishing…' : 'Print PDF'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isPolishing || isDigesting}
                    onClick={() => void handleExportWordPolished()}
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isPolishing ? 'Polishing…' : 'Word (.docx)'}</span>
                  </button>
                  {onSendToDocStudio && (
                    <button
                      type="button"
                      disabled={isPolishing || isDigesting}
                      onClick={async () => {
                        const ready = await ensurePolishedExportReady();
                        if (!ready) return;
                        const source = buildPolishedMarkdownString(ready.polishedText, digest);
                        if (!source) return;
                        onSendToDocStudio(ready.docData.title, source);
                      }}
                      className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Doc Studio</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isPolishing || isDigesting}
                    onClick={async () => {
                      const ready = await ensurePolishedExportReady();
                      if (!ready) return;
                      const source = buildPolishedMarkdownString(ready.polishedText, digest);
                      if (!source) return;
                      onConvertToPreziSlides(ready.docData.title, source);
                    }}
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium disabled:opacity-50"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    <span>Live Canvas</span>
                  </button>
                </div>
              )}
            </div>

            {error && (
              <div className="mx-5 mt-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/35 px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Two-Pane Transcript + Structured Output */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
              {/* Left: Live Transcript */}
              <div className="flex flex-col p-4 space-y-2 min-h-[220px]">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Live Transcript (editable)
                </span>
                <textarea
                  value={finalTranscript + interimText}
                  onChange={(e) => {
                    setFinalTranscript(e.target.value);
                    setInterimText('');
                  }}
                  placeholder={
                    speechSupported
                      ? 'Click "Listen live" to capture a meeting or lecture hands-free, or paste notes here...'
                      : 'Paste or type meeting notes here, then click "Structure notes now"...'
                  }
                  className="flex-1 w-full resize-none rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] p-3 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]"
                />
              </div>

              {/* Right: Print-Ready Polished Notes OR Structured Summary */}
              <div className="flex flex-col p-4 overflow-y-auto space-y-4 scroll-thin">
                {(digest || polishedNotes) && (
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 self-start shrink-0">
                    <button
                      type="button"
                      onClick={() => setRightTab('digest')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        rightTab === 'digest'
                          ? 'bg-white dark:bg-[#0F141B] text-slate-950 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Structured Digest
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightTab('polished')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        rightTab === 'polished'
                          ? 'bg-white dark:bg-[#0F141B] text-emerald-800 dark:text-emerald-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Print-Ready Notes
                    </button>
                  </div>
                )}

                {rightTab === 'polished' && polishedNotes ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 sm:p-5 text-slate-950 dark:text-slate-100">
                      <MarkdownContent content={polishedNotes} />
                    </div>
                  </div>
                ) : !digest ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 space-y-2">
                    <Sparkles className="w-6 h-6 text-slate-400" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Structured topics, tasks &amp; polished print-ready notes appear here
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                      Use <strong>Edit / Polish Notes</strong> to turn raw transcripts into a clean, print-ready document while keeping your original words intact.
                    </p>
                  </div>
                ) : (
                  <>
                    {digest.summary && (
                      <textarea
                        rows={3}
                        value={digest.summary}
                        onChange={(e) => setDigest({ ...digest, summary: e.target.value })}
                        className="w-full rounded-xl bg-slate-50 dark:bg-[#131922] border border-slate-200 dark:border-slate-800 p-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed focus:outline-none focus:border-[#0F52BA]"
                      />
                    )}

                    {digest.topics.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Key Topics
                        </h4>
                        {digest.topics.map((t, idx) => (
                          <div key={idx} className="space-y-1">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {t.title}
                            </p>
                            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                              {t.points.map((pt, pi) => (
                                <li key={pi}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                    {digest.actionItems.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Action Items
                        </h4>
                        <div className="space-y-1.5">
                          {digest.actionItems.map((item) => (
                            <div
                              key={item.id}
                              className={`w-full flex items-start gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                                item.done
                                  ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 text-slate-400'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => toggleActionItem(item.id)}
                                className={`flex-1 flex items-start gap-2.5 text-left ${
                                  item.done ? 'line-through' : ''
                                }`}
                              >
                                <span
                                  className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    item.done
                                      ? 'bg-[#0F52BA] border-[#0F52BA] text-white'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                </span>
                                <span>
                                  {item.text}
                                  {item.owner ? ` — ${item.owner}` : ''}
                                </span>
                              </button>
                              {onCreateReminder && !item.done && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onCreateReminder(
                                      item.text,
                                      `From meeting: ${meetingTitle}${item.owner ? ` · Owner: ${item.owner}` : ''}`,
                                      meetingId
                                    )
                                  }
                                  title="Add to Check-ins & Follow-ups"
                                  className="shrink-0 px-2 py-1 rounded-md text-[10.5px] font-medium inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#0F52BA]/15 hover:text-[#0F52BA] dark:hover:text-sky-300 transition-colors"
                                >
                                  <BellPlus className="w-3 h-3" />
                                  <span className="hidden sm:inline">Remind</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* One-tap Ship to Workspace */}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isPolishing || isDigesting}
                        onClick={async () => {
                          const ready = await ensurePolishedExportReady();
                          if (!ready) return;
                          const content = buildPolishedMarkdownString(ready.polishedText, digest);
                          if (!content) return;
                          onRequestMutation({
                            kind: 'create_doc',
                            title: ready.docData.title,
                            content,
                          });
                        }}
                        className="min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                        <span>{isPolishing ? 'Polishing…' : 'Save to Docs'}</span>
                      </button>

                      {digest.suggestedEmail && (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestMutation({
                              kind: 'create_draft',
                              to: digest.suggestedEmail?.to || '',
                              subject: digest.suggestedEmail?.subject || 'Meeting Follow-Up',
                              body: digest.suggestedEmail?.body || digest.summary,
                            })
                          }
                          className="min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                          <span>Gmail follow-up</span>
                        </button>
                      )}

                      {digest.suggestedEvent && (
                        <button
                          type="button"
                          onClick={() => {
                            const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
                            const end = new Date(
                              start.getTime() +
                                Math.max(15, digest.suggestedEvent?.durationMinutes || 30) * 60_000
                            );
                            onRequestMutation({
                              kind: 'create_event',
                              summary: digest.suggestedEvent?.summary || 'Follow-up Meeting',
                              startIso: start.toISOString(),
                              endIso: end.toISOString(),
                              location: '',
                              description: digest.suggestedEvent?.description || digest.summary,
                            });
                          }}
                          className="min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Calendar className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                          <span>Add Calendar event</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
