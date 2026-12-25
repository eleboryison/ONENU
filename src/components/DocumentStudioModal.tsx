import React, { useEffect, useRef, useState } from 'react';
import { getSavedUserApiKeys } from '../utils/byok';
import {
  ArrowLeft,
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  Pencil,
  Presentation,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { exportStructuredDoc } from '../services/exporters';
import type {
  ChatImage,
  DocStudioType,
  DocumentExportFormat,
  StructuredDocData,
  StudioHistoryItem,
  WorkspaceBrandKit,
} from '../types/chat';
import { fileToChatImage } from '../utils/media';
import { StudioHistoryPanel } from './StudioHistoryPanel';
import { VisualBlockRenderer } from './VisualBlockRenderer';

interface DocumentStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDoc: StructuredDocData | null;
  onDocChange?: (doc: StructuredDocData | null) => void;
  brandKit: WorkspaceBrandKit;
  workspaceId?: string;
  workspaceName?: string;
  historyItems: StudioHistoryItem[];
  onSaveHistory: (item: StudioHistoryItem) => void;
  onDeleteHistory: (itemId: string) => void;
  onSaveToGoogleDocs: (title: string, markdownContent: string) => void;
  onConvertToPreziSlides: (title: string, sourceText: string) => void;
  onShare?: (docData: StructuredDocData) => void;
  onNotify?: (msg: string) => void;
}

const EXPORT_FORMATS: Array<{
  format: DocumentExportFormat;
  label: string;
  ext: string;
  desc: string;
}> = [
  { format: 'docx', label: 'Word', ext: '.docx', desc: 'Formatted Microsoft Word doc' },
  { format: 'pdf', label: 'PDF', ext: '.pdf', desc: 'Print-ready multi-page PDF' },
  { format: 'xlsx', label: 'Excel', ext: '.xlsx', desc: 'Workbook with outline & tables' },
  { format: 'csv', label: 'CSV', ext: '.csv', desc: 'Comma-separated data sheet' },
  { format: 'html', label: 'Web HTML', ext: '.html', desc: 'Branded styled webpage' },
  { format: 'md', label: 'Markdown', ext: '.md', desc: 'Clean portable Markdown' },
  { format: 'txt', label: 'Plain Text', ext: '.txt', desc: 'Universal UTF-8 text' },
];

const DOC_TYPES: Array<{ id: DocStudioType; label: string }> = [
  { id: 'general', label: 'General Doc' },
  { id: 'formal-letter', label: 'Formal Letter' },
  { id: 'lesson-note', label: 'Lesson Note' },
  { id: 'board-proposal', label: 'Board Proposal' },
  { id: 'invoice-sheet', label: 'Invoice / Sheet' },
  { id: 'web-handout', label: 'Web Handout' },
];

const QUICK_REFINES = [
  'Make this warmer',
  'Tighten into bullets',
  'Make it more concise',
  'Make it more formal',
];

function docToMarkdownText(docData: StructuredDocData): string {
  const parts = [`# ${docData.title}`];
  if (docData.summary) parts.push(`> ${docData.summary}`);
  docData.sections.forEach((sec) => {
    parts.push(`## ${sec.heading}`);
    sec.paragraphs.forEach((p) => parts.push(p));
    if (sec.bullets?.length) parts.push(sec.bullets.map((b) => `- ${b}`).join('\n'));
    if (sec.checklist?.length) parts.push(sec.checklist.map((c) => `- [ ] ${c}`).join('\n'));
  });
  return parts.join('\n\n');
}

export function DocumentStudioModal({
  isOpen,
  onClose,
  initialDoc,
  onDocChange,
  brandKit,
  workspaceId = 'general',
  workspaceName,
  historyItems,
  onSaveHistory,
  onDeleteHistory,
  onSaveToGoogleDocs,
  onConvertToPreziSlides,
  onShare,
  onNotify,
}: DocumentStudioModalProps) {
  const [docData, setDocData] = useState<StructuredDocData | null>(initialDoc);
  const [promptInput, setPromptInput] = useState('');
  const [docTone, setDocTone] = useState('Executive & clear');
  const [docType, setDocType] = useState<DocStudioType>('general');
  const [snapImages, setSnapImages] = useState<ChatImage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStage, setGenStage] = useState('Reading brief…');
  const [genError, setGenError] = useState<string | null>(null);
  const [downloadedFmt, setDownloadedFmt] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedPara, setSelectedPara] = useState<{ secIdx: number; paraIdx: number } | null>(null);
  const [refineInstruction, setRefineInstruction] = useState('');
  const [isRefiningPara, setIsRefiningPara] = useState(false);
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);
  const genAbortRef = useRef<AbortController | null>(null);
  const refineAbortRef = useRef<AbortController | null>(null);

  const cleanupTimersAndRequests = () => {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
      downloadTimerRef.current = null;
    }
    genAbortRef.current?.abort();
    genAbortRef.current = null;
    refineAbortRef.current?.abort();
    refineAbortRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupTimersAndRequests();
    };
  }, []);

  useEffect(() => {
    setDocData(initialDoc);
    setIsEditing(false);
  }, [initialDoc]);

  const handleCloseModal = () => {
    onDocChange?.(docData);
    cleanupTimersAndRequests();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) {
      cleanupTimersAndRequests();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDocChange?.(docData);
        cleanupTimersAndRequests();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [docData, isOpen, onClose, onDocChange]);

  if (!isOpen) return null;

  const persistDoc = (next: StructuredDocData, toast?: string) => {
    const now = Date.now();
    onSaveHistory({
      id: next.id,
      kind: 'document',
      title: next.title || 'Untitled Document',
      summary: next.summary || next.sections[0]?.heading || '',
      workspaceId,
      payload: next,
      createdAt: next.createdAt || now,
      updatedAt: now,
    });
    if (toast) onNotify?.(toast);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!promptInput.trim() && snapImages.length === 0) || isGenerating) return;
    setGenError(null);
    setIsGenerating(true);
    setGenProgress(6);
    setGenStage('Analyzing brief…');

    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
    }
    const startedAt = Date.now();
    progressTimerRef.current = window.setInterval(() => {
      const elapsedSec = (Date.now() - startedAt) / 1000;
      const nextPct = Math.min(94, Math.round(6 + 88 * (1 - Math.exp(-elapsedSec / 6.5))));
      setGenProgress((prev) => (nextPct > prev ? nextPct : prev));
      if (nextPct < 24) setGenStage('Analyzing brief…');
      else if (nextPct < 52) setGenStage('Outlining sections…');
      else if (nextPct < 78) setGenStage('Writing content & tables…');
      else setGenStage('Polishing layout & formatting…');
    }, 200);

    genAbortRef.current?.abort();
    const controller = new AbortController();
    genAbortRef.current = controller;

    try {
      const res = await fetch('/api/studio/generate-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: promptInput.trim(),
          images: snapImages.map((img) => ({
            mimeType: img.mimeType,
            data: img.data,
            label: img.label,
          })),
          docTone,
          docType,
          workspaceName,
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.document) {
        throw new Error(json?.error || 'Could not create document.');
      }
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setGenProgress(100);
      setGenStage('Document ready!');

      const nextDoc: StructuredDocData = {
        id: `doc_${Date.now()}`,
        title: json.document.title,
        subtitle: json.document.subtitle || '',
        summary: json.document.summary || '',
        docType,
        workspaceName,
        brand: brandKit,
        sections: json.document.sections,
        createdAt: Date.now(),
      };
      await new Promise((r) => window.setTimeout(r, 180));
      if (controller.signal.aborted) return;
      setDocData(nextDoc);
      onDocChange?.(nextDoc);
      setIsEditing(false);
      setSelectedPara(null);
      persistDoc(nextDoc);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setGenError(err instanceof Error ? err.message : 'Unable to generate document.');
      }
    } finally {
      genAbortRef.current = null;
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setIsGenerating(false);
      setGenProgress(0);
    }
  };

  const handleReshapeDocType = async (nextType: DocStudioType) => {
    setDocType(nextType);
    if (!docData || isGenerating) return;
    setGenError(null);
    setIsGenerating(true);
    genAbortRef.current?.abort();
    const controller = new AbortController();
    genAbortRef.current = controller;
    try {
      const res = await fetch('/api/studio/generate-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: `Reshape this content into a ${DOC_TYPES.find((t) => t.id === nextType)?.label || nextType}: ${docData.title}`,
          sourceText: docToMarkdownText(docData),
          docTone,
          docType: nextType,
          workspaceName,
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.document) {
        throw new Error(json?.error || 'Could not reshape document.');
      }
      const nextDoc: StructuredDocData = {
        ...docData,
        title: json.document.title || docData.title,
        subtitle: json.document.subtitle || '',
        summary: json.document.summary || '',
        docType: nextType,
        sections: json.document.sections,
      };
      setDocData(nextDoc);
      onDocChange?.(nextDoc);
      setSelectedPara(null);
      persistDoc(nextDoc, `Reshaped as ${DOC_TYPES.find((t) => t.id === nextType)?.label}`);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setGenError(err instanceof Error ? err.message : 'Unable to reshape document right now.');
      }
    } finally {
      genAbortRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleRefineParagraph = async (instructionText: string) => {
    if (!docData || !selectedPara || isRefiningPara) return;
    const sec = docData.sections[selectedPara.secIdx];
    const original = sec?.paragraphs[selectedPara.paraIdx];
    if (!original || !instructionText.trim()) return;
    setIsRefiningPara(true);
    refineAbortRef.current?.abort();
    const controller = new AbortController();
    refineAbortRef.current = controller;
    try {
      const res = await fetch('/api/canvas/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          title: docData.title,
          fullDocument: docToMarkdownText(docData),
          selectedText: original,
          instruction: instructionText.trim(),
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.rewrittenText) {
        throw new Error(json?.error || 'Could not refine that paragraph.');
      }
      const nextSections = docData.sections.map((s, si) => {
        if (si !== selectedPara.secIdx) return s;
        const nextParas = [...s.paragraphs];
        nextParas[selectedPara.paraIdx] = String(json.rewrittenText).trim();
        return { ...s, paragraphs: nextParas };
      });
      const nextDoc: StructuredDocData = { ...docData, sections: nextSections };
      setDocData(nextDoc);
      onDocChange?.(nextDoc);
      persistDoc(nextDoc, 'Paragraph refined');
      setSelectedPara(null);
      setRefineInstruction('');
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        onNotify?.(err instanceof Error ? err.message : 'Unable to refine paragraph.');
      }
    } finally {
      refineAbortRef.current = null;
      setIsRefiningPara(false);
    }
  };

  const handleDownload = async (format: DocumentExportFormat, label: string) => {
    if (!docData) return;
    await exportStructuredDoc({ ...docData, brand: brandKit }, format);
    setDownloadedFmt(format);
    onNotify?.(`Downloaded ${label} (.${format})`);
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(() => {
      downloadTimerRef.current = null;
      setDownloadedFmt(null);
    }, 1800);
  };

  const updateSection = (
    secIdx: number,
    patch: Partial<StructuredDocData['sections'][number]>
  ) => {
    if (!docData) return;
    const sections = docData.sections.map((s, i) => (i === secIdx ? { ...s, ...patch } : s));
    setDocData({ ...docData, sections });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/55 backdrop-blur-[2px] onenu-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="ONENU Document Studio"
      onClick={handleCloseModal}
    >
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files || []).filter((f) =>
            f.type.startsWith('image/')
          );
          if (files.length) {
            const imgs = await Promise.all(
              files.slice(0, 3).map((f) => fileToChatImage(f, 'upload'))
            );
            setSnapImages((prev) => [...prev, ...imgs].slice(-3));
          }
          e.target.value = '';
        }}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
      >
        {/* Header */}
        <header className="h-14 px-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Back"
              className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <FileText className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-100 truncate">
              Doc Studio
            </h2>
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

            {docData && (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditing((p) => !p)}
                  className={`min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors ${
                    isEditing
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isEditing ? 'Done' : 'Edit'}</span>
                </button>
                {onShare && (
                  <button
                    type="button"
                    onClick={() => onShare(docData)}
                    title="Create shareable read-only link"
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => persistDoc(docData, 'Saved document to history')}
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocData(null);
                    setIsEditing(false);
                  }}
                  title="Create new document"
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">New</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close document studio"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 flex min-h-0">
          {historyOpen && (
            <StudioHistoryPanel
              title="Doc Studio History"
              items={historyItems}
              activeId={docData?.id}
              onClose={() => setHistoryOpen(false)}
              onOpenItem={(item) => {
                const payload = item.payload as StructuredDocData;
                setDocData({
                  ...payload,
                  id: item.id,
                  brand: payload.brand || brandKit,
                });
                setIsEditing(false);
                setHistoryOpen(false);
              }}
              onDownloadItem={async (item) => {
                const payload = item.payload as StructuredDocData;
                await exportStructuredDoc({ ...payload, brand: brandKit }, 'docx');
                onNotify?.(`Downloaded ${item.title} (.docx)`);
              }}
              onDeleteItem={(id) => {
                onDeleteHistory(id);
                if (docData?.id === id) setDocData(null);
              }}
            />
          )}

          {!docData ? (
            <div className="flex-1 overflow-y-auto p-5 sm:p-8 flex items-center justify-center">
              <form onSubmit={handleGenerate} className="w-full max-w-xl space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#0F52BA] dark:text-[#60A5FA]">
                    Word · PDF · Excel · CSV · HTML · Markdown
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-50">
                    Draft a multi-format document
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Every document is automatically saved to your History so you can revisit, edit, or download it in any format anytime.
                  </p>
                </div>

                {genError && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                    {genError}
                  </div>
                )}

                <textarea
                  rows={4}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder="e.g. Write a client onboarding checklist and quarterly rollout table for our new mobile app..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131922] p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]"
                />

                {snapImages.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {snapImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                      >
                        <img src={img.previewUrl} alt={img.label} className="h-16 w-24 object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setSnapImages((prev) => prev.filter((x) => x.id !== img.id))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => uploadRef.current?.click()}
                      className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>Snap notes / image</span>
                    </button>

                    <select
                      value={docTone}
                      onChange={(e) => setDocTone(e.target.value)}
                      aria-label="Document tone"
                      className="h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      <option value="Executive & clear">Executive</option>
                      <option value="Academic & cited">Academic</option>
                      <option value="Step-by-step playbook">Playbook</option>
                      <option value="Friendly & concise">Friendly</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={isGenerating || (!promptInput.trim() && snapImages.length === 0)}
                    className="min-h-[42px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-sm font-medium disabled:opacity-60 tabular-nums"
                  >
                    <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-pulse' : ''}`} />
                    <span>{isGenerating ? `Building document… ${genProgress}%` : 'Generate Document'}</span>
                  </button>
                </div>

                {isGenerating && (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={genProgress}
                    aria-label="Document generation progress"
                    className="rounded-xl border border-[#0F52BA]/20 bg-[#0F52BA]/5 dark:bg-[#3B82F6]/10 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <span className="text-slate-700 dark:text-slate-200">{genStage}</span>
                      <span className="font-semibold text-[#0F52BA] dark:text-[#60A5FA] tabular-nums">
                        {genProgress}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0F52BA] dark:bg-[#3B82F6] transition-all duration-200 ease-out"
                        style={{ width: `${genProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </form>
            </div>
          ) : (
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0">
              {/* Document Preview / Inline Edit Column */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 scroll-thin min-w-0">
                <div
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-5 sm:p-6 space-y-4"
                  style={{ borderTopWidth: 5, borderTopColor: brandKit.primaryColor }}
                >
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={docData.title}
                      onChange={(e) => setDocData({ ...docData, title: e.target.value })}
                      aria-label="Document title"
                      className="w-full font-display text-2xl font-bold text-slate-900 dark:text-slate-50 bg-transparent focus:outline-none border-b border-transparent focus:border-[#0F52BA]/40"
                    />
                    {isEditing ? (
                      <input
                        type="text"
                        value={docData.subtitle || ''}
                        placeholder="Optional subtitle…"
                        onChange={(e) => setDocData({ ...docData, subtitle: e.target.value })}
                        className="w-full text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0F141B] rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      docData.subtitle && (
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          {docData.subtitle}
                        </p>
                      )
                    )}
                  </div>

                  {isEditing ? (
                    <textarea
                      rows={3}
                      value={docData.summary}
                      onChange={(e) => setDocData({ ...docData, summary: e.target.value })}
                      placeholder="Executive summary…"
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#0F141B] px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#0F52BA]"
                    />
                  ) : (
                    docData.summary && (
                      <div
                        className="rounded-xl bg-slate-50 dark:bg-[#0F141B] px-4 py-3 text-sm text-slate-700 dark:text-slate-300 border-l-4"
                        style={{ borderLeftColor: brandKit.accentColor }}
                      >
                        {docData.summary}
                      </div>
                    )
                  )}

                  <div className="space-y-5 pt-2">
                    {docData.sections.map((sec, idx) => (
                      <section key={idx} className="space-y-2.5">
                        {isEditing ? (
                          <>
                            <input
                              type="text"
                              value={sec.heading}
                              onChange={(e) => updateSection(idx, { heading: e.target.value })}
                              className="w-full font-display text-base font-semibold bg-slate-50 dark:bg-[#0F141B] rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-700"
                              style={{ color: brandKit.primaryColor }}
                            />
                            <textarea
                              rows={Math.max(2, sec.paragraphs.length * 2)}
                              value={sec.paragraphs.join('\n\n')}
                              onChange={(e) =>
                                updateSection(idx, {
                                  paragraphs: e.target.value
                                    .split(/\n\n+/)
                                    .map((p) => p.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="w-full text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#0F141B] rounded-lg p-2.5 border border-slate-200 dark:border-slate-700"
                            />
                            {sec.bullets && (
                              <textarea
                                rows={Math.max(2, sec.bullets.length)}
                                value={sec.bullets.join('\n')}
                                placeholder="One bullet per line…"
                                onChange={(e) =>
                                  updateSection(idx, {
                                    bullets: e.target.value
                                      .split('\n')
                                      .map((b) => b.trim())
                                      .filter(Boolean),
                                  })
                                }
                                className="w-full text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#0F141B] rounded-lg p-2.5 border border-slate-200 dark:border-slate-700"
                              />
                            )}
                          </>
                        ) : (
                          <>
                            <h3
                              className="font-display text-base font-semibold border-b border-slate-100 dark:border-slate-800 pb-1.5"
                              style={{ color: brandKit.primaryColor }}
                            >
                              {sec.heading}
                            </h3>
                            {sec.paragraphs.map((p, pi) => {
                              const isSelected =
                                selectedPara?.secIdx === idx && selectedPara?.paraIdx === pi;
                              return (
                                <div key={pi} className="group space-y-2">
                                  <p
                                    onClick={() =>
                                      setSelectedPara(isSelected ? null : { secIdx: idx, paraIdx: pi })
                                    }
                                    title="Click to refine just this paragraph"
                                    className={`text-sm text-slate-800 dark:text-slate-200 leading-relaxed rounded-lg px-2 py-1 -mx-2 cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-[#0F52BA]/8 dark:bg-[#60A5FA]/12 ring-1 ring-[#0F52BA]/40'
                                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                                    }`}
                                  >
                                    {p}
                                  </p>
                                  {isSelected && (
                                    <div className="rounded-xl border border-[#0F52BA]/30 bg-slate-50 dark:bg-[#0F141B] p-2.5 space-y-2 shadow-sm">
                                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#0B47A9] dark:text-[#93C5FD]">
                                        <span className="inline-flex items-center gap-1">
                                          <Wand2 className="w-3 h-3" />
                                          Refine this paragraph
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setSelectedPara(null)}
                                          className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {QUICK_REFINES.map((q) => (
                                          <button
                                            key={q}
                                            type="button"
                                            disabled={isRefiningPara}
                                            onClick={() => void handleRefineParagraph(q)}
                                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:border-[#0B47A9] disabled:opacity-50"
                                          >
                                            {q}
                                          </button>
                                        ))}
                                      </div>
                                      <form
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          void handleRefineParagraph(refineInstruction);
                                        }}
                                        className="flex gap-1.5"
                                      >
                                        <input
                                          type="text"
                                          value={refineInstruction}
                                          onChange={(e) => setRefineInstruction(e.target.value)}
                                          placeholder="Or describe how to rewrite it..."
                                          className="flex-1 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-950 dark:text-slate-100 focus:outline-none focus:border-[#0B47A9]"
                                        />
                                        <button
                                          type="submit"
                                          disabled={isRefiningPara || !refineInstruction.trim()}
                                          className="h-8 px-3 rounded-lg bg-[#0F52BA] text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50"
                                        >
                                          {isRefiningPara ? (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <span>Apply</span>
                                          )}
                                        </button>
                                      </form>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {sec.bullets && sec.bullets.length > 0 && (
                              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                                {sec.bullets.map((b, bi) => (
                                  <li key={bi}>{b}</li>
                                ))}
                              </ul>
                            )}
                            {sec.checklist && sec.checklist.length > 0 && (
                              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                                {sec.checklist.map((c, ci) => (
                                  <li key={ci} className="flex items-start gap-2">
                                    <span className="mt-1 w-3.5 h-3.5 rounded border border-slate-400 shrink-0" />
                                    <span>{c}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </>
                        )}
                        {sec.table && sec.table.headers.length > 0 && (
                          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead className="bg-slate-50 dark:bg-[#0F141B]">
                                <tr>
                                  {sec.table.headers.map((h, hi) => (
                                    <th
                                      key={hi}
                                      className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800"
                                    >
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {sec.table.rows.map((r, ri) => (
                                  <tr key={ri}>
                                    {sec.table!.headers.map((_, ci) => (
                                      <td
                                        key={ci}
                                        className="px-3 py-2 text-slate-700 dark:text-slate-300 tabular-nums"
                                      >
                                        {r[ci] ?? ''}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {sec.visual && (
                          <VisualBlockRenderer
                            visual={sec.visual}
                            primaryColor={brandKit.primaryColor}
                            accentColor={brandKit.accentColor}
                          />
                        )}
                      </section>
                    ))}
                  </div>
                </div>
              </div>

              {/* Download Formats, Smart Type Switcher & Workspace Actions Sidebar */}
              <aside className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0C1117] p-4 space-y-4 overflow-y-auto shrink-0">
                {/* Smart Document Type Switcher */}
                <div className="space-y-1.5">
                  <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Reshape Document Type
                  </h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DOC_TYPES.map((dt) => {
                      const active = (docData.docType || docType) === dt.id;
                      return (
                        <button
                          key={dt.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleReshapeDocType(dt.id)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            active
                              ? 'border-[#0B47A9] bg-[#0B47A9]/10 text-[#0B47A9] dark:border-[#60A5FA] dark:text-[#93C5FD]'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-800 dark:text-slate-200 hover:border-[#0B47A9]/50'
                          }`}
                        >
                          {dt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Download any format
                  </h4>
                  <p className="text-[11.5px] text-slate-600 dark:text-slate-400">
                    Click any paragraph on the left to refine it inline.
                  </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {EXPORT_FORMATS.map((item) => {
                    const isDone = downloadedFmt === item.format;
                    return (
                      <button
                        key={item.format}
                        type="button"
                        onClick={() => handleDownload(item.format, item.label)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-[#0F52BA]/50 px-3 py-2 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span>{item.label}</span>
                            <span className="font-mono text-[10.5px] text-slate-500">
                              {item.ext}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden lg:block">
                            {item.desc}
                          </div>
                        </div>
                        {isDone ? (
                          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : item.format === 'xlsx' || item.format === 'csv' ? (
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Download className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToGoogleDocs(docData.title, docToMarkdownText(docData))
                    }
                    className="w-full min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                    <span>Save to Google Docs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onConvertToPreziSlides(docData.title, docToMarkdownText(docData))
                    }
                    className="w-full min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    <span>Turn into Live Canvas</span>
                  </button>
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
