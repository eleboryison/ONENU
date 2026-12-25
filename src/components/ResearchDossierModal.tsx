import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getSavedUserApiKeys } from '../utils/byok';
import {
  ArrowLeft,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Pencil,
  Presentation,
  Save,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { exportStructuredDoc } from '../services/exporters';
import type {
  ResearchDossier,
  StructuredDocData,
  StudioHistoryItem,
  WorkspaceBrandKit,
} from '../types/chat';
import { getHostname } from '../utils/media';
import { StudioHistoryPanel } from './StudioHistoryPanel';
import { VisualBlockRenderer } from './VisualBlockRenderer';

interface ResearchDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDossier?: ResearchDossier | null;
  onDossierChange?: (dossier: ResearchDossier | null) => void;
  brandKit: WorkspaceBrandKit;
  workspaceId?: string;
  workspaceName?: string;
  historyItems: StudioHistoryItem[];
  onSaveHistory: (item: StudioHistoryItem) => void;
  onDeleteHistory: (itemId: string) => void;
  onOpenInDocumentStudio: (doc: StructuredDocData) => void;
  onConvertToPreziSlides: (title: string, sourceText: string) => void;
  onSaveToGoogleDocs: (title: string, content: string) => void;
  onShare?: (dossier: ResearchDossier) => void;
  onNotify?: (msg: string) => void;
}

export function ResearchDossierModal({
  isOpen,
  onClose,
  initialDossier,
  onDossierChange,
  brandKit,
  workspaceId = 'general',
  workspaceName,
  historyItems,
  onSaveHistory,
  onDeleteHistory,
  onOpenInDocumentStudio,
  onConvertToPreziSlides,
  onSaveToGoogleDocs,
  onShare,
  onNotify,
}: ResearchDossierModalProps) {
  const [topic, setTopic] = useState(initialDossier?.topic || '');
  const [focus, setFocus] = useState('');
  const [dossier, setDossier] = useState<ResearchDossier | null>(initialDossier || null);
  const [isResearching, setIsResearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const researchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!initialDossier) return;
    setDossier(initialDossier);
    setTopic(initialDossier.topic || '');
    setIsEditing(false);
    setError(null);
  }, [initialDossier]);

  const handleCloseModal = useCallback(() => {
    onDossierChange?.(dossier);
    researchAbortRef.current?.abort();
    researchAbortRef.current = null;
    onClose();
  }, [dossier, onClose, onDossierChange]);

  useEffect(() => {
    if (!isOpen) {
      researchAbortRef.current?.abort();
      researchAbortRef.current = null;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleCloseModal, isOpen]);

  useEffect(() => {
    return () => {
      researchAbortRef.current?.abort();
      researchAbortRef.current = null;
    };
  }, []);

  if (!isOpen) return null;

  const persistDossier = (next: ResearchDossier, toast?: string) => {
    const now = Date.now();
    onSaveHistory({
      id: next.id,
      kind: 'research',
      title: next.topic || 'Research Dossier',
      summary: next.executiveSummary || next.keyFindings[0] || '',
      workspaceId,
      payload: next,
      createdAt: next.createdAt || now,
      updatedAt: now,
    });
    if (toast) onNotify?.(toast);
  };

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || isResearching) return;
    setError(null);
    setIsResearching(true);
    researchAbortRef.current?.abort();
    const controller = new AbortController();
    researchAbortRef.current = controller;

    try {
      const res = await fetch('/api/studio/research-dossier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          topic: topic.trim(),
          focus: focus.trim(),
          workspaceName,
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.dossier) {
        throw new Error(data?.error || 'Could not compile research dossier.');
      }
      const next = data.dossier as ResearchDossier;
      const withId: ResearchDossier = {
        ...next,
        id: next.id || `res_${Date.now()}`,
        createdAt: next.createdAt || Date.now(),
      };
      setDossier(withId);
      onDossierChange?.(withId);
      setIsEditing(false);
      persistDossier(withId);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Unable to complete research.');
      }
    } finally {
      researchAbortRef.current = null;
      setIsResearching(false);
    }
  };

  const toStructuredDoc = (d: ResearchDossier): StructuredDocData => ({
    id: d.id,
    title: d.topic,
    subtitle: d.keyFindings[0] ? 'Deep Multi-Source Research Dossier' : undefined,
    summary: d.executiveSummary,
    workspaceName,
    brand: brandKit,
    sections: [
      ...(d.keyFindings.length > 0
        ? [
            {
              heading: 'Key Verified Findings',
              paragraphs: [],
              bullets: d.keyFindings,
            },
          ]
        : []),
      ...d.sections,
    ],
    sources: d.sources,
    createdAt: d.createdAt,
  });

  const toMarkdown = (d: ResearchDossier): string => {
    const parts = [`# ${d.topic}`, `> ${d.executiveSummary}`];
    if (d.keyFindings.length) {
      parts.push(`## Key Findings\n${d.keyFindings.map((f) => `- ${f}`).join('\n')}`);
    }
    d.sections.forEach((s) => {
      parts.push(`## ${s.heading}`);
      s.paragraphs.forEach((p) => parts.push(p));
      if (s.bullets?.length) parts.push(s.bullets.map((b) => `- ${b}`).join('\n'));
    });
    if (d.sources.length) {
      parts.push(`## Sources\n${d.sources.map((s) => `- [${s.title}](${s.url})`).join('\n')}`);
    }
    return parts.join('\n\n');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/55 backdrop-blur-[2px] onenu-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Deep Research Dossier Builder"
      onClick={handleCloseModal}
    >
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
            <Globe className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-slate-100 truncate">
              Deep Research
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

            {dossier && (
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
                    onClick={() => onShare(dossier)}
                    title="Create shareable read-only link"
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => persistDossier(dossier, 'Saved research dossier to history')}
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Save</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close research dossier"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 flex min-h-0">
          {historyOpen && (
            <StudioHistoryPanel
              title="Research History"
              items={historyItems}
              activeId={dossier?.id}
              onClose={() => setHistoryOpen(false)}
              onOpenItem={(item) => {
                const payload = item.payload as ResearchDossier;
                setDossier({ ...payload, id: item.id });
                setIsEditing(false);
                setHistoryOpen(false);
              }}
              onDownloadItem={async (item) => {
                const payload = item.payload as ResearchDossier;
                await exportStructuredDoc(toStructuredDoc(payload), 'docx');
                onNotify?.(`Downloaded ${item.title} (.docx)`);
              }}
              onDeleteItem={(id) => {
                onDeleteHistory(id);
                if (dossier?.id === id) setDossier(null);
              }}
            />
          )}

          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            {/* Search / Compile Form */}
            <form
              onSubmit={handleRunResearch}
              className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#131922] space-y-2.5 shrink-0"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Topic to research across live sources (e.g. Global EV battery costs 2026)"
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={isResearching || !topic.trim()}
                  className="h-10 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs sm:text-sm font-medium disabled:opacity-50 shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isResearching ? 'Researching web…' : 'Compile Dossier'}</span>
                </button>
              </div>
              <input
                type="text"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="Optional focus angle (e.g. compare top 4 manufacturers, policy impact, or pricing trends)"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0F52BA]"
              />
              {error && (
                <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
              )}
            </form>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 scroll-thin">
              {isResearching ? (
                <div className="py-16 flex flex-col items-center text-center gap-3">
                  <div className="w-8 h-8 rounded-full border-2 border-[#0F52BA] border-t-transparent animate-spin" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Cross-checking live sources and structuring findings…
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    This runs deep multi-source grounding with citations and tables.
                  </p>
                </div>
              ) : !dossier ? (
                <div className="py-14 text-center space-y-2 max-w-md mx-auto">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Citation-backed Executive Dossiers in one step
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Every dossier is saved automatically to your History so you can reopen, refine, download as Word/PDF/Excel, or turn it into Live Canvas later.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Action Export Bar */}
                  <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={async () => {
                        await exportStructuredDoc(toStructuredDoc(dossier), 'docx');
                        onNotify?.('Downloaded Research Dossier (.docx)');
                      }}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Word (.docx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInDocumentStudio(toStructuredDoc(dossier))}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Edit &amp; Export in Doc Studio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConvertToPreziSlides(dossier.topic, toMarkdown(dossier))}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Presentation className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                      <span>Build Live Canvas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSaveToGoogleDocs(dossier.topic, toMarkdown(dossier))}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Save to Google Docs</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={dossier.topic}
                      onChange={(e) => setDossier({ ...dossier, topic: e.target.value })}
                      className="w-full font-display text-2xl font-bold text-slate-900 dark:text-slate-50 bg-transparent focus:outline-none border-b border-transparent focus:border-[#0F52BA]/40"
                    />
                    {isEditing ? (
                      <textarea
                        rows={4}
                        value={dossier.executiveSummary}
                        onChange={(e) =>
                          setDossier({ ...dossier, executiveSummary: e.target.value })
                        }
                        className="w-full text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-[#131922] border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-[#0F52BA]"
                      />
                    ) : (
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#131922] border-l-4 border-[#0F52BA] px-4 py-3 rounded-r-xl">
                        {dossier.executiveSummary}
                      </p>
                    )}
                  </div>

                  {dossier.keyFindings.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Key Findings
                      </h4>
                      <ul className="space-y-1.5">
                        {dossier.keyFindings.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300"
                          >
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {dossier.sections.map((sec, idx) => (
                    <section key={idx} className="space-y-2.5">
                      <h4
                        className="font-display text-base font-semibold border-b border-slate-100 dark:border-slate-800 pb-1"
                        style={{ color: brandKit.primaryColor }}
                      >
                        {sec.heading}
                      </h4>
                      {sec.paragraphs.map((p, pi) => (
                        <p key={pi} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {p}
                        </p>
                      ))}
                      {sec.bullets && sec.bullets.length > 0 && (
                        <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                          {sec.bullets.map((b, bi) => (
                            <li key={bi}>{b}</li>
                          ))}
                        </ul>
                      )}
                      {sec.table && sec.table.headers.length > 0 && (
                        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 dark:bg-[#131922]">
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

                  {dossier.sources.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Verified Web Sources ({dossier.sources.length})
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {dossier.sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131922] hover:border-[#0F52BA]/40 px-3 py-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                {src.title}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 truncate">
                                {getHostname(src.url)}
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
