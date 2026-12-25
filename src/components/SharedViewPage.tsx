import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { loadSharedStudioItem } from '../services/cloudSync';
import { exportPreziToPptx, exportStructuredDoc } from '../services/exporters';
import type {
  PreziDeck,
  PreziFrame,
  ResearchDossier,
  SharedStudioRecord,
  StructuredDocData,
} from '../types/chat';
import { SlideDetailExplorer } from './SlideDetailExplorer';
import { VisualBlockRenderer } from './VisualBlockRenderer';

interface SharedViewPageProps {
  shareId: string;
  onOpenApp: () => void;
}

function SharedSlidesViewer({
  deck,
  onOpenApp,
}: {
  deck: PreziDeck;
  onOpenApp: () => void;
}) {
  const frames = useMemo(() => (Array.isArray(deck.frames) ? deck.frames : []), [deck.frames]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [detailLineIdx, setDetailLineIdx] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  const activeFrame: PreziFrame | null = activeIndex >= 0 ? frames[activeIndex] ?? null : null;
  const primaryColor = deck.brand?.primaryColor || '#3B82F6';
  const accentColor = deck.brand?.accentColor || '#2DD4BF';
  const isLight = deck.theme === 'editorial-light';

  const handleDownload = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportPreziToPptx(deck);
    } finally {
      setExporting(false);
    }
  };

  const activeDetail =
    activeFrame && detailLineIdx !== null
      ? activeFrame.lineDetails?.[String(detailLineIdx)] ?? null
      : null;

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isLight
          ? 'bg-gradient-to-br from-slate-50 via-white to-sky-50 text-slate-900'
          : 'bg-gradient-to-br from-[#070B14] via-[#0E1830] to-[#070B14] text-slate-100'
      }`}
    >
      <header
        className={`h-14 px-4 sm:px-6 border-b flex items-center justify-between gap-3 sticky top-0 z-20 backdrop-blur-md ${
          isLight
            ? 'bg-white/85 border-slate-200'
            : 'bg-[#090F1E]/85 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Presentation className="w-4 h-4 shrink-0" style={{ color: primaryColor }} />
          <span className="font-display text-sm sm:text-base font-semibold truncate">
            {deck.title}
          </span>
          <span className="hidden sm:inline text-[11px] opacity-60 shrink-0">
            · Read-only presentation
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveIndex(-1)}
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
              isLight ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-white/10 text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={exporting}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border ${
              isLight
                ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                : 'border-white/15 bg-white/5 hover:bg-white/10 text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'PPTX'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenApp}
            className="min-h-[34px] px-3 rounded-lg bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <span>Open ONENU</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8">
        {!activeFrame ? (
          <div className="max-w-5xl w-full space-y-8">
            <div className="text-center space-y-3">
              <div
                className="text-xs font-bold uppercase tracking-[0.22em]"
                style={{ color: accentColor }}
              >
                Live Canvas · Shared View
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight">
                {deck.title}
              </h1>
              {deck.subtitle && (
                <p className={`text-base sm:text-lg max-w-2xl mx-auto ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {deck.subtitle}
                </p>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => frames.length > 0 && setActiveIndex(0)}
                  className="min-h-[42px] px-6 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg"
                  style={{ backgroundColor: primaryColor }}
                >
                  <span>Start presentation</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {frames.map((frame, idx) => (
                <button
                  key={frame.id || idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`text-left rounded-2xl border p-5 transition-all hover:scale-[1.02] ${
                    isLight
                      ? 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
                      : 'bg-white/[0.045] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div
                    className="text-[11px] font-bold uppercase tracking-[0.16em] mb-1.5"
                    style={{ color: frame.clusterColor || primaryColor }}
                  >
                    {String(idx + 1).padStart(2, '0')} · {frame.kicker}
                  </div>
                  <h2 className="font-display text-lg font-bold leading-snug mb-2">
                    {frame.title}
                  </h2>
                  <p className={`text-xs line-clamp-2 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {frame.bullets?.[0] || frame.speakerNotes}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl w-full animate-onenu-pop">
            <article
              className={`rounded-3xl border-2 p-6 sm:p-10 shadow-2xl space-y-5 ${
                isLight
                  ? 'bg-white border-slate-200'
                  : 'bg-[#0E162B]/95 border-white/15'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-bold uppercase tracking-[0.18em]"
                  style={{ color: activeFrame.clusterColor || primaryColor }}
                >
                  {String(activeIndex + 1).padStart(2, '0')} · {activeFrame.kicker}
                </span>
                <span className={`text-xs tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {activeIndex + 1} / {frames.length}
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-4xl font-bold leading-tight animate-onenu-drop">
                {activeFrame.title}
              </h2>

              <ul className="space-y-2.5">
                {(activeFrame.bullets || []).map((line, bi) => {
                  const hasCachedDetail = Boolean(activeFrame.lineDetails?.[String(bi)]);
                  return (
                    <li key={bi}>
                      <button
                        type="button"
                        disabled={!hasCachedDetail}
                        onClick={() => hasCachedDetail && setDetailLineIdx(bi)}
                        className={`w-full text-left rounded-xl border-l-4 px-4 py-3 text-[15px] leading-relaxed flex items-center justify-between gap-3 transition-all ${
                          hasCachedDetail
                            ? isLight
                              ? 'bg-slate-50 hover:bg-sky-50 border-[#0F52BA] cursor-pointer'
                              : 'bg-white/[0.05] hover:bg-white/[0.1] cursor-pointer'
                            : isLight
                              ? 'bg-slate-50/70 border-transparent cursor-default'
                              : 'bg-white/[0.03] border-transparent cursor-default'
                        }`}
                        style={
                          hasCachedDetail && !isLight
                            ? { borderLeftColor: activeFrame.clusterColor || accentColor }
                            : undefined
                        }
                      >
                        <span>{line}</span>
                        {hasCachedDetail && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0"
                            style={{ color: activeFrame.clusterColor || accentColor }}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>View</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {activeFrame.calloutMetric && (
                <div
                  className={`rounded-2xl px-4 py-3 border-l-4 ${
                    isLight ? 'bg-slate-50' : 'bg-white/5'
                  }`}
                  style={{ borderLeftColor: activeFrame.clusterColor || primaryColor }}
                >
                  <div className="font-display text-2xl font-bold tabular-nums">
                    {activeFrame.calloutMetric.value}
                  </div>
                  <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {activeFrame.calloutMetric.label}
                  </div>
                </div>
              )}

              {activeFrame.visual && (
                <VisualBlockRenderer
                  visual={activeFrame.visual}
                  primaryColor={primaryColor}
                  accentColor={accentColor}
                  compact
                />
              )}
            </article>
          </div>
        )}
      </main>

      {activeFrame && (
        <footer
          className={`border-t px-4 sm:px-6 py-3 flex items-center justify-between gap-3 backdrop-blur-md ${
            isLight
              ? 'bg-white/90 border-slate-200'
              : 'bg-[#090F1E]/90 border-white/10'
          }`}
        >
          <p className={`text-xs truncate flex-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {activeFrame.speakerNotes}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev > 0 ? prev - 1 : -1))}
              className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                isLight ? 'border-slate-300 text-slate-800' : 'border-white/15 text-white'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => (prev < frames.length - 1 ? prev + 1 : -1))
              }
              className="min-h-[34px] px-4 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1"
              style={{ backgroundColor: primaryColor }}
            >
              <span>{activeIndex < frames.length - 1 ? 'Next' : 'Overview'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>
      )}

      {activeFrame && detailLineIdx !== null && (
        <SlideDetailExplorer
          detail={activeDetail}
          lineText={activeFrame.bullets?.[detailLineIdx] || ''}
          lineIndex={detailLineIdx}
          totalLines={activeFrame.bullets?.length || 1}
          slideTitle={activeFrame.title}
          slideNumber={activeIndex + 1}
          hasNextSlide={activeIndex < frames.length - 1}
          isLoading={false}
          error={null}
          accentColor={activeFrame.clusterColor || primaryColor}
          secondaryColor={accentColor}
          themeIsLight={isLight}
          readOnly
          onBack={() => setDetailLineIdx(null)}
          onPrevLine={() => {
            if (detailLineIdx > 0) setDetailLineIdx(detailLineIdx - 1);
          }}
          onNext={() => {
            const total = activeFrame.bullets?.length || 0;
            if (detailLineIdx < total - 1) {
              setDetailLineIdx(detailLineIdx + 1);
            } else {
              setDetailLineIdx(null);
              setActiveIndex(activeIndex < frames.length - 1 ? activeIndex + 1 : -1);
            }
          }}
        />
      )}
    </div>
  );
}

export function SharedViewPage({ shareId, onOpenApp }: SharedViewPageProps) {
  const [record, setRecord] = useState<SharedStudioRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadSharedStudioItem(shareId)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setError('This shared link could not be found or has been removed.');
        } else {
          setRecord(res);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load this shared item right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#070B14] text-slate-200 gap-3 p-6">
        <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
        <p className="text-sm text-slate-400">Loading shared ONENU creation…</p>
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#070B14] text-slate-100 p-6 text-center space-y-4">
        <Sparkles className="w-9 h-9 text-sky-400" />
        <h1 className="font-display text-2xl font-bold">Link unavailable</h1>
        <p className="text-sm text-slate-400 max-w-md">{error || 'This link is no longer active.'}</p>
        <button
          type="button"
          onClick={onOpenApp}
          className="min-h-[40px] px-5 rounded-xl bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-sm font-medium"
        >
          Open ONENU
        </button>
      </div>
    );
  }

  if (record.kind === 'slides') {
    return (
      <SharedSlidesViewer deck={record.payload as PreziDeck} onOpenApp={onOpenApp} />
    );
  }

  const isResearch = record.kind === 'research';
  const docData = record.payload as StructuredDocData;
  const dossier = record.payload as ResearchDossier;
  const sections = (isResearch ? dossier.sections : docData.sections) || [];
  const sources = (isResearch ? dossier.sources : docData.sources) || [];
  const summaryText = isResearch ? dossier.executiveSummary : docData.summary;

  const handleDownloadDocx = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const normalizedDoc: StructuredDocData = isResearch
        ? {
            id: dossier.id || record.id,
            title: dossier.topic || record.title,
            summary: dossier.executiveSummary || record.summary,
            brand: {
              primaryColor: '#0F52BA',
              accentColor: '#0D9488',
              fontPairing: 'Outfit',
              tagline: 'ONENU Deep Research',
            },
            sections: dossier.sections || [],
            sources: dossier.sources || [],
            createdAt: dossier.createdAt || record.createdAt,
          }
        : docData;
      await exportStructuredDoc(normalizedDoc, 'docx');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFBFD] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100">
      <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0D1117]/90 backdrop-blur-md sticky top-0 z-20 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isResearch ? (
            <BookOpen className="w-4 h-4 text-amber-500 shrink-0" />
          ) : (
            <FileText className="w-4 h-4 text-[#0F52BA] dark:text-sky-400 shrink-0" />
          )}
          <span className="font-display text-sm font-semibold truncate">{record.title}</span>
          <span className="hidden sm:inline text-xs text-slate-400 shrink-0">
            · Shared read-only
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadDocx}
            disabled={exporting}
            className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Saving…' : 'Word (.docx)'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenApp}
            className="min-h-[34px] px-3 rounded-lg bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-xs font-medium"
          >
            Open ONENU
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-10 space-y-8">
        <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#0F52BA] dark:text-sky-400">
            {isResearch ? 'ONENU Deep Research' : 'ONENU Doc Studio'}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
            {record.title}
          </h1>
          {summaryText && (
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {summaryText}
            </p>
          )}
        </div>

        {isResearch && dossier.keyFindings && dossier.keyFindings.length > 0 && (
          <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 space-y-2.5">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Key Findings
            </h2>
            <ul className="space-y-1.5 text-sm leading-relaxed list-disc pl-5">
              {dossier.keyFindings.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </section>
        )}

        {sections.map((sec, idx) => (
          <section key={idx} className="space-y-3">
            <h2 className="font-display text-xl font-bold">{sec.heading}</h2>
            {(sec.paragraphs || []).map((p, pi) => (
              <p key={pi} className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                {p}
              </p>
            ))}
            {sec.bullets && sec.bullets.length > 0 && (
              <ul className="list-disc pl-5 space-y-1.5 text-[15px] text-slate-700 dark:text-slate-300">
                {sec.bullets.map((b, bi) => (
                  <li key={bi}>{b}</li>
                ))}
              </ul>
            )}
            {sec.table && sec.table.headers?.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800/80">
                    <tr>
                      {sec.table.headers.map((h, hi) => (
                        <th key={hi} className="text-left px-3 py-2 font-semibold border-b border-slate-200 dark:border-slate-700">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(sec.table.rows || []).map((row, ri) => (
                      <tr key={ri} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {sec.visual && <VisualBlockRenderer visual={sec.visual} />}
          </section>
        ))}

        {sources.length > 0 && (
          <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
              Sources
            </h2>
            <ul className="space-y-1.5">
              {sources.map((src, i) => (
                <li key={i}>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-[#0F52BA] dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>{src.title || src.url}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
