import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Unlink,
  X,
} from 'lucide-react';
import { clearWorkspaceAccessToken, getWorkspaceAccessToken } from '../firebase';
import {
  WorkspaceAuthError,
  createCalendarEvent,
  createGmailDraft,
  createGoogleDoc,
  ensureWorkspaceTokenInteractive,
  listDriveFiles,
  listRecentEmails,
  listUpcomingEvents,
  readDriveFileText,
  sendGmailEmail,
} from '../services/workspace';
import type {
  WorkspaceCalendarEvent,
  WorkspaceDriveFile,
  WorkspaceEmailSummary,
  WorkspaceMutationAction,
} from '../types/chat';

interface WorkspaceConfirmDialogProps {
  action: WorkspaceMutationAction | null;
  userApiKeys?: Record<string, string>;
  onClose: () => void;
  onComplete: (summaryText: string, externalUrl?: string) => void;
}

export function WorkspaceConfirmDialog({
  action,
  userApiKeys,
  onClose,
  onComplete,
}: WorkspaceConfirmDialogProps) {
  const [title, setTitle] = useState('');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [startIso, setStartIso] = useState('');
  const [endIso, setEndIso] = useState('');
  const [location, setLocation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safetyCaution, setSafetyCaution] = useState<boolean>(false);

  useEffect(() => {
    setError(null);
    setSubmitting(false);
    setSafetyCaution(false);
    if (!action) return;
    if (action.kind === 'create_doc') {
      setTitle(action.title);
      setBody(action.content);
    } else if (action.kind === 'create_draft' || action.kind === 'send_email') {
      setTo(action.to);
      setSubject(action.subject);
      setBody(action.body);
    } else if (action.kind === 'create_event') {
      setTitle(action.summary);
      setStartIso(action.startIso.slice(0, 16));
      setEndIso(action.endIso.slice(0, 16));
      setLocation(action.location);
      setBody(action.description);
    }

    if (action.kind === 'send_email') {
      const controller = new AbortController();
      fetch('/api/decision/safety-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: action.kind,
          description: `Send email to ${action.to || 'unspecified recipient'} with subject "${action.subject}".`,
          userApiKeys,
        }),
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && data.safeToRun === false) {
            setSafetyCaution(true);
          }
        })
        .catch(() => {
          // silently ignore network/abort
        });
      return () => controller.abort();
    }
  }, [action, userApiKeys]);

  if (!action) return null;

  const heading =
    action.kind === 'create_doc'
      ? 'Save to Google Docs'
      : action.kind === 'send_email'
        ? 'Confirm sending email'
        : action.kind === 'create_draft'
          ? 'Save draft in Gmail'
          : 'Create Google Calendar event';

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await ensureWorkspaceTokenInteractive();
      if (action.kind === 'create_doc') {
        const created = await createGoogleDoc(title, body);
        onComplete(`Saved "${title.trim() || 'ONENU Notes'}" to Google Docs.`, created.url);
      } else if (action.kind === 'create_draft') {
        await createGmailDraft(to, subject, body);
        onComplete(`Saved Gmail draft "${subject.trim() || 'Draft'}".`);
      } else if (action.kind === 'send_email') {
        await sendGmailEmail(to, subject, body);
        onComplete(`Sent email "${subject.trim() || 'Message'}" to ${to.trim()}.`);
      } else if (action.kind === 'create_event') {
        const created = await createCalendarEvent({
          summary: title,
          startIso,
          endIso,
          location,
          description: body,
        });
        onComplete(`Added "${title.trim() || 'Event'}" to Google Calendar.`, created.htmlLink);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete that Google Workspace action.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ws-confirm-title"
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 h-14 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h2
            id="ws-confirm-title"
            className="font-display text-[15.5px] font-semibold text-slate-900 dark:text-slate-100"
          >
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel action"
            className="min-h-[38px] min-w-[38px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 scroll-thin pb-safe">
          <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Review the details below before ONENU updates your Google account.
          </p>

          {safetyCaution && (
            <p className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-[12.5px] text-amber-800 dark:text-amber-200 leading-relaxed">
              This action sends an external email that cannot be undone. Double-check the recipient and message before confirming.
            </p>
          )}

          {(action.kind === 'create_draft' || action.kind === 'send_email') && (
            <>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  To {action.kind === 'send_email' ? '(required)' : '(optional for draft)'}
                </label>
                <input
                  type="email"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  required={action.kind === 'send_email'}
                  placeholder="recipient@example.com"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 text-[13.5px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 text-[13.5px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60"
                />
              </div>
            </>
          )}

          {(action.kind === 'create_doc' || action.kind === 'create_event') && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {action.kind === 'create_doc' ? 'Document title' : 'Event title'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 text-[13.5px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60"
              />
            </div>
          )}

          {action.kind === 'create_event' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Starts
                  </label>
                  <input
                    type="datetime-local"
                    value={startIso}
                    onChange={(e) => setStartIso(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Ends
                  </label>
                  <input
                    type="datetime-local"
                    value={endIso}
                    onChange={(e) => setEndIso(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Location (optional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Meet link or address"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3 text-[13.5px] text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {action.kind === 'create_event' ? 'Description' : 'Content'}
            </label>
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] p-3 text-[13.5px] leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60"
            />
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0 pb-safe">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-xs font-medium disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{action.kind === 'send_email' ? 'Send email' : 'Confirm'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

interface WorkspaceHubModalProps {
  isOpen: boolean;
  initialTab?: 'drive' | 'gmail' | 'calendar';
  onClose: () => void;
  onBack?: () => void;
  onSendPromptToChat: (prompt: string) => void;
  onRequestMutation: (action: WorkspaceMutationAction) => void;
}

export function WorkspaceHubModal({
  isOpen,
  initialTab = 'drive',
  onClose,
  onBack,
  onSendPromptToChat,
  onRequestMutation,
}: WorkspaceHubModalProps) {
  const [tab, setTab] = useState<'drive' | 'gmail' | 'calendar'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [driveSearch, setDriveSearch] = useState('');
  const [driveFiles, setDriveFiles] = useState<WorkspaceDriveFile[]>([]);
  const [emails, setEmails] = useState<WorkspaceEmailSummary[]>([]);
  const [events, setEvents] = useState<WorkspaceCalendarEvent[]>([]);
  const [readingFileId, setReadingFileId] = useState<string | null>(null);

  const loadTab = useCallback(
    async (activeTab: 'drive' | 'gmail' | 'calendar', queryText = '') => {
      setLoading(true);
      setError(null);
      setNeedsReconnect(false);
      try {
        if (activeTab === 'drive') {
          setDriveFiles(await listDriveFiles(queryText));
        } else if (activeTab === 'gmail') {
          setEmails(await listRecentEmails());
        } else {
          setEvents(await listUpcomingEvents());
        }
      } catch (err) {
        if (err instanceof WorkspaceAuthError) {
          setNeedsReconnect(true);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load Google Workspace data.');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    loadTab(tab, driveSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const handleReconnect = async () => {
    setError(null);
    setLoading(true);
    try {
      await ensureWorkspaceTokenInteractive();
      setNeedsReconnect(false);
      await loadTab(tab, driveSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Google Workspace.');
      setLoading(false);
    }
  };

  const handleAskDriveFile = async (file: WorkspaceDriveFile) => {
    setReadingFileId(file.id);
    setError(null);
    try {
      const content = await readDriveFileText(file);
      onClose();
      onSendPromptToChat(
        `Please read and summarize my Google Drive file "${file.name}":\n\n${content}`
      );
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsReconnect(true);
      } else {
        setError(err instanceof Error ? err.message : 'Could not read that Drive file.');
      }
    } finally {
      setReadingFileId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-hub-title"
    >
      <div
        className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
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
            <h2
              id="workspace-hub-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              Google Workspace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Workspace"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Service Tabs */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131922] border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setTab('drive')}
              className={`min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'drive'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Drive &amp; Docs</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('gmail')}
              className={`min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'gmail'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Gmail</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('calendar')}
              className={`min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'calendar'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {getWorkspaceAccessToken() && !needsReconnect && (
              <button
                type="button"
                onClick={() => {
                  clearWorkspaceAccessToken();
                  setDriveFiles([]);
                  setEmails([]);
                  setEvents([]);
                  setNeedsReconnect(true);
                }}
                aria-label="Disconnect Google Workspace"
                title="Disconnect Google Workspace for this session"
                className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 whitespace-nowrap"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Disconnect</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => loadTab(tab, driveSearch)}
              disabled={loading}
              aria-label="Refresh Workspace data"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 scroll-thin pb-safe">
          {needsReconnect ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131922] p-6 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-[#0F52BA] dark:text-[#60A5FA] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Connect Google Workspace for this session
                </p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Re-confirm access with Google to browse Drive, summarize Gmail, save Docs, or schedule Calendar events.
                </p>
              </div>
              <button
                type="button"
                onClick={handleReconnect}
                disabled={loading}
                className="min-h-[42px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-[13.5px] font-medium transition-colors"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Connect Google Workspace</span>
              </button>
            </div>
          ) : loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/35 px-4 py-3 text-[13px] text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : tab === 'drive' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadTab('drive', driveSearch);
                  }}
                  className="relative flex-1"
                >
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="Search Google Drive files..."
                    className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/60"
                  />
                </form>
                <button
                  type="button"
                  onClick={() =>
                    onRequestMutation({
                      kind: 'create_doc',
                      title: 'ONENU Notes',
                      content: '',
                    })
                  }
                  className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Doc</span>
                </button>
              </div>

              {driveFiles.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-500 dark:text-slate-400">
                  No Google Drive files matched that search.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {driveFiles.map((file) => (
                    <div
                      key={file.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#131922]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                            {file.name}
                          </div>
                          {file.modifiedTime && (
                            <div className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                              Updated {new Date(file.modifiedTime).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${file.name}`}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAskDriveFile(file)}
                          disabled={readingFileId === file.id}
                          className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0F52BA] dark:text-[#93C5FD] hover:bg-[#0F52BA]/8 whitespace-nowrap"
                        >
                          {readingFileId === file.id ? 'Reading…' : 'Ask ONENU'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'gmail' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Recent inbox messages
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onRequestMutation({
                        kind: 'create_draft',
                        to: '',
                        subject: '',
                        body: '',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    New draft
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestMutation({
                        kind: 'send_email',
                        to: '',
                        subject: '',
                        body: '',
                      })
                    }
                    className="min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-xs font-medium whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" />
                    <span>Compose</span>
                  </button>
                </div>
              </div>

              {emails.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-500 dark:text-slate-400">
                  No recent Gmail messages found.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {emails.map((email) => (
                    <div
                      key={email.id}
                      className="px-4 py-3 flex items-start justify-between gap-3 bg-white dark:bg-[#131922]"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                          {email.subject}
                        </div>
                        <div className="text-[12px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {email.from}
                        </div>
                        {email.snippet && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1">
                            {email.snippet}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSendPromptToChat(
                            `Summarize this email and suggest a polite reply:\n\nFrom: ${email.from}\nSubject: ${email.subject}\nSnippet: ${email.snippet}`
                          );
                        }}
                        className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0F52BA] dark:text-[#93C5FD] hover:bg-[#0F52BA]/8 shrink-0 whitespace-nowrap"
                      >
                        Summarize
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Upcoming Calendar events
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const start = new Date(Date.now() + 60 * 60 * 1000);
                    const end = new Date(start.getTime() + 60 * 60 * 1000);
                    onRequestMutation({
                      kind: 'create_event',
                      summary: '',
                      startIso: start.toISOString(),
                      endIso: end.toISOString(),
                      location: '',
                      description: '',
                    });
                  }}
                  className="min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New event</span>
                </button>
              </div>

              {events.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-500 dark:text-slate-400">
                  No upcoming events on your primary calendar.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#131922]"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                          {ev.summary}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {ev.start ? new Date(ev.start).toLocaleString() : 'All day'}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </div>
                      </div>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${ev.summary} in Google Calendar`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
