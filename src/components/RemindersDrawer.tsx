import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ReminderItem } from '../types/chat';
import { transcribeAudioBlob } from '../utils/geminiVoice';
import { formatReminderDue } from '../utils/reminders';

interface RemindersDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  reminders: ReminderItem[];
  onAddReminder: (input: { title: string; note: string; dueAtMs: number; sourceKind?: ReminderItem['sourceKind'] }) => void;
  onToggleDone: (id: string) => void;
  onSnooze: (id: string, nextDueAtMs: number) => void;
  onDelete: (id: string) => void;
  onNotify?: (msg: string) => void;
}

function getTomorrowMorningMs(): number {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

function getLaterTodayMs(): number {
  const d = new Date();
  if (d.getHours() < 17) {
    d.setHours(18, 0, 0, 0);
    return d.getTime();
  }
  return Date.now() + 2 * 3_600_000;
}

export function RemindersDrawer({
  isOpen,
  onClose,
  onBack,
  reminders,
  onAddReminder,
  onToggleDone,
  onSnooze,
  onDelete,
  onNotify,
}: RemindersDrawerProps) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [preset, setPreset] = useState<'1h' | 'later' | 'tomorrow' | 'custom'>('1h');
  const [customDateTime, setCustomDateTime] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const { dueItems, upcomingItems, doneItems } = useMemo(() => {
    const now = Date.now();
    const due: ReminderItem[] = [];
    const upcoming: ReminderItem[] = [];
    const done: ReminderItem[] = [];
    for (const r of reminders) {
      if (r.status === 'done') {
        done.push(r);
      } else if (r.dueAtMs <= now + 5 * 60_000) {
        due.push(r);
      } else {
        upcoming.push(r);
      }
    }
    due.sort((a, b) => a.dueAtMs - b.dueAtMs);
    upcoming.sort((a, b) => a.dueAtMs - b.dueAtMs);
    done.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return { dueItems: due, upcomingItems: upcoming, doneItems: done };
  }, [reminders]);

  if (!isOpen) return null;

  const computeDueAtMs = (): number => {
    if (preset === 'later') return getLaterTodayMs();
    if (preset === 'tomorrow') return getTomorrowMorningMs();
    if (preset === 'custom' && customDateTime) {
      const parsed = new Date(customDateTime).getTime();
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return Date.now() + 3_600_000;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddReminder({
      title: title.trim(),
      note: note.trim(),
      dueAtMs: computeDueAtMs(),
      sourceKind: 'manual',
    });
    setTitle('');
    setNote('');
    setCustomDateTime('');
    setPreset('1h');
  };

  const handleVoiceToggle = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onNotify?.('Microphone recording is not available in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        setIsTranscribing(true);
        try {
          const text = await transcribeAudioBlob(blob);
          if (text) {
            setTitle((prev) => (prev ? `${prev} ${text}` : text));
          }
        } catch {
          onNotify?.('Could not transcribe that voice note.');
        } finally {
          setIsTranscribing(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      onNotify?.('Please allow microphone access to dictate a check-in.');
    }
  };

  const renderItem = (item: ReminderItem) => {
    const due = formatReminderDue(item.dueAtMs);
    const isDone = item.status === 'done';
    return (
      <div
        key={item.id}
        className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
          isDone
            ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/60 dark:bg-[#0D1117]/60 opacity-70'
            : due.isOverdue
              ? 'border-amber-500/40 bg-amber-500/5'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111722]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={() => onToggleDone(item.id)}
            aria-label={isDone ? 'Mark open' : 'Mark complete'}
            className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
              isDone
                ? 'bg-emerald-500 border-emerald-500 text-white'
                : 'border-slate-300 dark:border-slate-600 hover:border-[#0F52BA]'
            }`}
          >
            {isDone && <Check className="w-3 h-3" />}
          </button>

          <div className="min-w-0 flex-1">
            <p className={`text-sm font-medium leading-snug ${isDone ? 'line-through text-slate-500' : ''}`}>
              {item.title}
            </p>
            {item.note && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {item.note}
              </p>
            )}
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  isDone
                    ? 'text-slate-400'
                    : due.isOverdue
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>{due.label}</span>
              </span>
              {item.sourceKind !== 'manual' && (
                <span className="text-[10.5px] uppercase tracking-wider text-slate-400">
                  · from {item.sourceKind}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label="Delete reminder"
            className="text-slate-400 hover:text-rose-500 p-1 rounded-lg transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {!isDone && (
          <div className="flex items-center gap-1.5 pl-7">
            <button
              type="button"
              onClick={() => onSnooze(item.id, Date.now() + 3_600_000)}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              +1h
            </button>
            <button
              type="button"
              onClick={() => onSnooze(item.id, getTomorrowMorningMs())}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              Tomorrow
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Gentle Check-ins">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-xs onenu-backdrop-enter" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0D1117] text-slate-950 dark:text-slate-100 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col onenu-panel-enter">
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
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
            <Bell className="w-4.5 h-4.5 text-[#0B47A9] dark:text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold truncate">Check-ins &amp; Follow-ups</h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-400 truncate">
                Gentle nudges synced across your devices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close check-ins"
            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </header>

        {/* Quick Add Form */}
        <form onSubmit={handleSubmit} className="p-4 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5 bg-slate-50/70 dark:bg-[#0F141C] shrink-0">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What should ONENU gently remind you about?"
              className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D14] text-sm focus:outline-none focus:border-[#0F52BA]"
            />
            <button
              type="button"
              onClick={handleVoiceToggle}
              title={isRecording ? 'Stop recording' : 'Dictate check-in'}
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                isRecording
                  ? 'bg-rose-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D14] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isTranscribing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isRecording ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note or context…"
            className="w-full h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D14] text-xs focus:outline-none focus:border-[#0F52BA]"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['1h', 'In 1 hour'],
                ['later', 'Later today'],
                ['tomorrow', 'Tomorrow 9am'],
                ['custom', 'Pick time'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPreset(id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  preset === id
                    ? 'bg-[#0F52BA] text-white'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <input
              type="datetime-local"
              value={customDateTime}
              onChange={(e) => setCustomDateTime(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D14] text-xs focus:outline-none focus:border-[#0F52BA]"
            />
          )}

          <button
            type="submit"
            disabled={!title.trim()}
            className="w-full h-9 rounded-xl bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save check-in</span>
          </button>
        </form>

        {/* Lists */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 scroll-thin">
          {reminders.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CalendarClock className="w-9 h-9 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No check-ins yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add one above, dictate with the mic, or turn any Meeting Notes action item into a reminder.
              </p>
            </div>
          ) : (
            <>
              {dueItems.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Due now ({dueItems.length})
                  </h3>
                  <div className="space-y-2">{dueItems.map(renderItem)}</div>
                </section>
              )}

              {upcomingItems.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Upcoming ({upcomingItems.length})
                  </h3>
                  <div className="space-y-2">{upcomingItems.map(renderItem)}</div>
                </section>
              )}

              {doneItems.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Completed ({doneItems.length})
                  </h3>
                  <div className="space-y-2">{doneItems.map(renderItem)}</div>
                </section>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
