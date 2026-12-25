import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getSavedUserApiKeys } from '../utils/byok';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileText,
  ListChecks,
  Loader2,
  Mail,
  Pencil,
  Presentation,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { exportStructuredDoc, markdownToStructuredDoc } from '../services/exporters';
import type {
  CanvasDocument,
  DocumentExportFormat,
  WorkspaceBrandKit,
} from '../types/chat';
import { MarkdownContent } from './MarkdownContent';

interface CanvasPanelProps {
  doc: CanvasDocument | null;
  isOpen: boolean;
  brandKit: WorkspaceBrandKit;
  workspaceName?: string;
  onClose: () => void;
  onChangeDoc: (next: CanvasDocument) => void;
  onRefineWithAi: (doc: CanvasDocument) => void;
  onSaveToGoogleDocs: (doc: CanvasDocument) => void;
  onDraftInGmail: (doc: CanvasDocument) => void;
  onConvertToSlides: (doc: CanvasDocument) => void;
  onNotify?: (msg: string) => void;
}

interface SelectionRange {
  start: number;
  end: number;
  text: string;
}

function findSelectedRangeInMarkdown(source: string, selectedText: string): SelectionRange | null {
  const cleaned = selectedText.trim();
  if (cleaned.length < 4) return null;

  const exactIdx = source.indexOf(cleaned);
  if (exactIdx !== -1) {
    return { start: exactIdx, end: exactIdx + cleaned.length, text: cleaned };
  }

  // Fallback for selections spanning markdown syntax (bold, bullets, headings)
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const escapedWords = words
      .slice(0, 12)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const fuzzyPattern = new RegExp(escapedWords.join('[\\s\\*`#_>-]{1,8}'), 'm');
    const match = fuzzyPattern.exec(source);
    if (match && typeof match.index === 'number') {
      return {
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
      };
    }
  }

  // Fallback line match
  const firstLine = cleaned.split(/\r?\n/)[0]?.trim();
  if (firstLine && firstLine.length >= 6) {
    const idx = source.indexOf(firstLine);
    if (idx !== -1) {
      return { start: idx, end: idx + firstLine.length, text: firstLine };
    }
  }

  return null;
}

export function CanvasPanel({
  doc,
  isOpen,
  brandKit,
  workspaceName,
  onClose,
  onChangeDoc,
  onRefineWithAi,
  onSaveToGoogleDocs,
  onDraftInGmail,
  onConvertToSlides,
  onNotify,
}: CanvasPanelProps) {
  const [mode, setMode] = useState<'preview' | 'edit' | 'checklist'>('preview');
  const [copied, setCopied] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [customInstruction, setCustomInstruction] = useState('');
  const [isRewritingSelection, setIsRewritingSelection] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const rewriteAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelection(null);
    setCustomInstruction('');
    setUndoStack([]);
  }, [doc?.id]);

  useEffect(() => {
    if (!isOpen) {
      rewriteAbortRef.current?.abort();
      rewriteAbortRef.current = null;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      return;
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      rewriteAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const checklistItems = useMemo(() => {
    if (!doc?.content) return [];
    const lines = doc.content.split(/\r?\n/);
    const extracted: Array<{ index: number; text: string; checked: boolean }> = [];
    lines.forEach((line, idx) => {
      const task = line.match(/^\s*[-*•]\s+\[([ xX])\]\s+(.+)$/);
      if (task) {
        extracted.push({
          index: idx,
          text: task[2],
          checked: task[1].toLowerCase() === 'x',
        });
        return;
      }
      const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);
      if (bullet) {
        extracted.push({ index: idx, text: bullet[1], checked: false });
      }
    });
    return extracted;
  }, [doc?.content]);

  if (!isOpen || !doc) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadFormat = async (format: DocumentExportFormat, label: string) => {
    setExportMenuOpen(false);
    const structured = markdownToStructuredDoc(
      doc.title || 'ONENU Canvas',
      doc.content,
      brandKit,
      workspaceName
    );
    await exportStructuredDoc(structured, format);
    onNotify?.(`Downloaded ${label} (.${format})`);
  };

  const toggleChecklistLine = (lineIdx: number) => {
    const lines = doc.content.split(/\r?\n/);
    const target = lines[lineIdx] || '';
    const taskMatch = target.match(/^(\s*[-*•]\s+)\[([ xX])\](\s+.+)$/);
    if (taskMatch) {
      const nextMark = taskMatch[2].toLowerCase() === 'x' ? ' ' : 'x';
      lines[lineIdx] = `${taskMatch[1]}[${nextMark}]${taskMatch[3]}`;
    } else {
      const bullet = target.match(/^(\s*)(?:[-*•]|\d+[.)])\s+(.+)$/);
      if (bullet) {
        lines[lineIdx] = `${bullet[1]}- [x] ${bullet[2]}`;
      }
    }
    onChangeDoc({ ...doc, content: lines.join('\n'), updatedAt: Date.now() });
  };

  const captureTextareaSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end - start < 4) {
      setSelection(null);
      return;
    }
    const text = doc.content.slice(start, end);
    if (text.trim().length >= 4) {
      setSelection({ start, end, text });
    }
  };

  const capturePreviewSelection = () => {
    const raw = window.getSelection()?.toString() || '';
    if (raw.trim().length < 4) return;
    const range = findSelectedRangeInMarkdown(doc.content, raw);
    if (range) {
      setSelection(range);
    }
  };

  const handleRewriteSelection = async (instructionText: string) => {
    if (!selection || !instructionText.trim() || isRewritingSelection) return;
    setIsRewritingSelection(true);
    rewriteAbortRef.current?.abort();
    const controller = new AbortController();
    rewriteAbortRef.current = controller;
    try {
      const res = await fetch('/api/canvas/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          title: doc.title,
          fullDocument: doc.content,
          selectedText: selection.text,
          instruction: instructionText.trim(),
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        rewrittenText?: string;
        error?: string;
      };
      if (!res.ok || !json.rewrittenText) {
        throw new Error(json.error || 'Could not rewrite that selection.');
      }

      const nextContent =
        doc.content.slice(0, selection.start) +
        json.rewrittenText +
        doc.content.slice(selection.end);

      setUndoStack((prev) => [...prev.slice(-9), doc.content]);
      onChangeDoc({ ...doc, content: nextContent, updatedAt: Date.now() });
      setSelection(null);
      setCustomInstruction('');
      onNotify?.('Updated selected passage in Canvas');
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        onNotify?.(
          err instanceof Error ? err.message : 'Unable to rewrite that selection right now.'
        );
      }
    } finally {
      rewriteAbortRef.current = null;
      setIsRewritingSelection(false);
    }
  };

  const handleUndoAiEdit = () => {
    if (undoStack.length === 0) return;
    const previousContent = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setSelection(null);
    onChangeDoc({ ...doc, content: previousContent, updatedAt: Date.now() });
    onNotify?.('Reverted Canvas change');
  };

  const panelBody = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F141B] lg:border-l border-slate-200/95 dark:border-slate-800">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 h-14 px-4 border-b border-slate-200/95 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <input
          type="text"
          value={doc.title}
          onChange={(e) =>
            onChangeDoc({ ...doc, title: e.target.value, updatedAt: Date.now() })
          }
          aria-label="Canvas title"
          placeholder="Untitled Canvas"
          className="flex-1 min-w-0 font-display text-[15px] font-semibold text-slate-950 dark:text-slate-100 bg-transparent focus:outline-none truncate"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close side canvas"
          className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mode Tabs & Quick Actions */}
      <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFF3F8] dark:bg-[#131922] border border-slate-300/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setSelection(null);
              setMode('preview');
            }}
            className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'preview'
                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-100 shadow-sm'
                : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => {
              setSelection(null);
              setMode('edit');
            }}
            className={`min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'edit'
                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-100 shadow-sm'
                : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <Pencil className="w-3 h-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelection(null);
              setMode('checklist');
            }}
            className={`min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'checklist'
                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-100 shadow-sm'
                : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <ListChecks className="w-3 h-3" />
            <span>Steps</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndoAiEdit}
              title="Undo last AI edit"
              aria-label="Undo AI edit"
              className="min-h-[34px] px-2 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-[#0B47A9] dark:text-[#93C5FD] hover:bg-[#0F52BA]/10 dark:hover:bg-[#60A5FA]/15 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Copy content"
            aria-label="Copy canvas content"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              title="Download in Word, PDF, Excel, HTML, Markdown, or Text"
              aria-label="Download canvas document"
              className="min-h-[34px] px-2 inline-flex items-center gap-1 rounded-lg text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 mt-1 w-44 rounded-xl border border-slate-300/90 dark:border-slate-800 bg-white dark:bg-[#131922] shadow-xl py-1 z-30">
                {(
                  [
                    ['docx', 'Word (.docx)'],
                    ['pdf', 'PDF (.pdf)'],
                    ['xlsx', 'Excel (.xlsx)'],
                    ['csv', 'CSV (.csv)'],
                    ['html', 'HTML (.html)'],
                    ['md', 'Markdown (.md)'],
                    ['txt', 'Plain Text (.txt)'],
                  ] as Array<[DocumentExportFormat, string]>
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleDownloadFormat(fmt, label)}
                    className="w-full px-3 py-1.5 text-left text-xs font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Selection Rewrite Bar */}
      {selection && mode !== 'checklist' && (
        <div className="px-4 py-2.5 border-b border-[#0F52BA]/20 bg-[#0F52BA]/[0.05] dark:bg-[#60A5FA]/[0.08] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#0F52BA] dark:text-[#93C5FD] truncate">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Selected: “{selection.text.replace(/\s+/g, ' ').slice(0, 48)}
                {selection.text.length > 48 ? '…' : ''}”
              </span>
            </span>
            <button
              type="button"
              onClick={() => setSelection(null)}
              aria-label="Clear selection"
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ['Rewrite clearer', 'Rewrite this clearly and crisply while preserving meaning'],
              ['Expand', 'Expand this passage with helpful detail and concrete depth'],
              ['Shorten', 'Condense this passage to be concise and direct'],
              ['Steps', 'Turn this passage into clean actionable bullet steps'],
            ].map(([label, prompt]) => (
              <button
                key={label}
                type="button"
                disabled={isRewritingSelection}
                onClick={() => void handleRewriteSelection(prompt)}
                className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-[11.5px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#0F52BA]/50 dark:hover:border-[#60A5FA]/50 transition-colors disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRewriteSelection(customInstruction);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="Ask ONENU how to edit this selection…"
              aria-label="Custom rewrite instruction"
              disabled={isRewritingSelection}
              className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0F52BA]"
            />
            <button
              type="submit"
              disabled={isRewritingSelection || !customInstruction.trim()}
              className="h-8 px-3 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-xs font-medium disabled:opacity-50 shrink-0"
            >
              {isRewritingSelection ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <span>Apply</span>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 scroll-thin">
        {mode === 'edit' ? (
            <textarea
            ref={textareaRef}
            value={doc.content}
            onChange={(e) => {
              setSelection(null);
              onChangeDoc({ ...doc, content: e.target.value, updatedAt: Date.now() });
            }}
            onSelect={captureTextareaSelection}
            onMouseUp={captureTextareaSelection}
            onKeyUp={captureTextareaSelection}
            aria-label="Edit canvas markdown"
            className="w-full h-full min-h-[320px] resize-none rounded-xl border border-slate-300/90 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#131922] p-3.5 text-[14px] leading-relaxed font-mono text-slate-950 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]/70 dark:focus:border-[#60A5FA]/60"
          />
        ) : mode === 'checklist' ? (
          checklistItems.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-300">
                No step items detected yet
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Switch to Edit and add bullet lines, or ask ONENU for a step-by-step guide.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {checklistItems.map((item) => (
                <button
                  key={item.index}
                  type="button"
                  role="checkbox"
                  aria-checked={item.checked}
                  onClick={() => toggleChecklistLine(item.index)}
                  className={`w-full flex items-start gap-2.5 text-left rounded-xl border px-3.5 py-2.5 text-[14px] leading-relaxed transition-colors ${
                    item.checked
                      ? 'border-emerald-300/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 text-slate-600 dark:text-slate-400'
                      : 'border-slate-300/85 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#131922] text-slate-950 dark:text-slate-200 hover:border-[#0F52BA]/50'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-[18px] h-[18px] rounded-md border flex items-center justify-center shrink-0 ${
                      item.checked
                        ? 'bg-[#0F52BA] border-[#0F52BA] dark:bg-[#2563EB] dark:border-[#2563EB] text-white'
                        : 'border-slate-400 dark:border-slate-600 bg-white dark:bg-[#0F141B]'
                    }`}
                  >
                    {item.checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className={item.checked ? 'line-through' : ''}>{item.text}</span>
                </button>
              ))}
            </div>
          )
        ) : (
          <div
            ref={previewRef}
            onMouseUp={capturePreviewSelection}
            onKeyUp={capturePreviewSelection}
            className="space-y-2"
          >
            <p className="text-[11px] text-slate-600 dark:text-slate-500 select-none">
              Highlight any passage below or in Edit mode to rewrite it inline.
            </p>
            <MarkdownContent content={doc.content} />
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-3.5 border-t border-slate-200/95 dark:border-slate-800 flex flex-wrap items-center gap-2 shrink-0 pb-safe bg-[#F6F8FC] dark:bg-[#0C1117]">
        <button
          type="button"
          onClick={() => onRefineWithAi(doc)}
          className="flex-1 min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-xs font-medium transition-colors whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Ask ONENU to refine</span>
        </button>
        <button
          type="button"
          onClick={() => onConvertToSlides(doc)}
          className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Presentation className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA]" />
          <span>Live Canvas</span>
        </button>
        <button
          type="button"
          onClick={() => onSaveToGoogleDocs(doc)}
          className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA]" />
          <span>Google Docs</span>
        </button>
        <button
          type="button"
          onClick={() => onDraftInGmail(doc)}
          className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Mail className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA]" />
          <span>Gmail</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[400px] xl:w-[440px] shrink-0 h-full">{panelBody}</aside>
      <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
        <button
          type="button"
          aria-label="Dismiss side canvas"
          onClick={onClose}
          className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        />
        <div className="relative z-10 h-[86dvh] flex flex-col rounded-t-3xl overflow-hidden bg-white dark:bg-[#0F141B] shadow-2xl">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto my-2.5 shrink-0" />
          <div className="flex-1 overflow-hidden">{panelBody}</div>
        </div>
      </div>
    </>
  );
}
