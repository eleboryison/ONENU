import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Download,
  FileText,
  FolderOpen,
  Globe,
  Presentation,
  Radio,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { StudioHistoryItem, StudioItemKind } from '../types/chat';
import { formatHistoryDate, getStudioKindLabel } from '../utils/studioHistory';

interface OnenuStudioHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: StudioHistoryItem[];
  onLaunchStudio: (kind: StudioItemKind) => void;
  onOpenLibrary: () => void;
  onOpenItem: (item: StudioHistoryItem) => void;
  onDownloadItem?: (item: StudioHistoryItem) => void;
  onShareItem?: (item: StudioHistoryItem) => void;
  onDeleteItem?: (id: string) => void;
}

interface StudioCardMeta {
  kind: StudioItemKind;
  title: string;
  tagline: string;
  icon: React.ComponentType<{ className?: string }>;
  accentText: string;
  iconBg: string;
  hoverBorder: string;
}

const STUDIO_CARDS: StudioCardMeta[] = [
  {
    kind: 'slides',
    title: 'Live Canvas',
    tagline: 'Zoom nodes & living scenes',
    icon: Presentation,
    accentText: 'text-[#0F52BA] dark:text-[#60A5FA]',
    iconBg: 'bg-[#0F52BA]/10 dark:bg-[#3B82F6]/15',
    hoverBorder: 'hover:border-[#0F52BA]/45 dark:hover:border-[#60A5FA]/45',
  },
  {
    kind: 'document',
    title: 'Doc Studio',
    tagline: 'Word, PDF, Excel & HTML',
    icon: FileText,
    accentText: 'text-emerald-600 dark:text-emerald-400',
    iconBg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
    hoverBorder: 'hover:border-emerald-500/45 dark:hover:border-emerald-400/45',
  },
  {
    kind: 'meeting',
    title: 'Meeting Notes',
    tagline: 'Live capture & tasks',
    icon: Radio,
    accentText: 'text-rose-600 dark:text-rose-400',
    iconBg: 'bg-rose-500/10 dark:bg-rose-500/15',
    hoverBorder: 'hover:border-rose-500/45 dark:hover:border-rose-400/45',
  },
  {
    kind: 'research',
    title: 'Deep Research',
    tagline: 'Cited web dossiers',
    icon: Globe,
    accentText: 'text-amber-600 dark:text-amber-400',
    iconBg: 'bg-amber-500/10 dark:bg-amber-500/15',
    hoverBorder: 'hover:border-amber-500/45 dark:hover:border-amber-400/45',
  },
];

function getItemIcon(kind: StudioItemKind) {
  if (kind === 'slides') return { Icon: Presentation, cls: 'text-[#0F52BA] dark:text-[#60A5FA]' };
  if (kind === 'document') return { Icon: FileText, cls: 'text-emerald-600 dark:text-emerald-400' };
  if (kind === 'meeting') return { Icon: Radio, cls: 'text-rose-600 dark:text-rose-400' };
  return { Icon: Globe, cls: 'text-amber-600 dark:text-amber-400' };
}

export function OnenuStudioHubModal({
  isOpen,
  onClose,
  items,
  onLaunchStudio,
  onOpenLibrary,
  onOpenItem,
  onDownloadItem,
  onShareItem,
  onDeleteItem,
}: OnenuStudioHubModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const counts: Record<StudioItemKind, number> = {
    slides: 0,
    document: 0,
    meeting: 0,
    research: 0,
  };
  for (const item of items) {
    if (item.kind in counts) counts[item.kind] += 1;
  }

  const recentItems = items.slice(0, 8);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ONENU Studio"
      className="fixed inset-0 z-[60] flex flex-col bg-slate-50/95 dark:bg-[#070B12]/96 backdrop-blur-xl overflow-hidden onenu-backdrop-enter"
    >
      {/* Lightweight Static Ambient Backdrop Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/4 w-[560px] h-[560px] rounded-full opacity-45 dark:opacity-55"
        style={{ background: 'radial-gradient(circle, rgba(15,82,186,0.28), transparent 68%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-44 right-1/5 w-[520px] h-[520px] rounded-full opacity-35 dark:opacity-45"
        style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.18), transparent 68%)' }}
      />

      {/* Top Bar */}
      <header className="relative z-10 h-14 px-4 sm:px-7 border-b border-slate-200/95 dark:border-slate-800/80 flex items-center justify-between gap-4 shrink-0 bg-white/85 dark:bg-[#0A0F18]/70 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to chat"
            className="min-h-[34px] -ml-1 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="w-8 h-8 rounded-lg bg-[#0F52BA] text-white flex items-center justify-center shadow-md shadow-[#0F52BA]/25 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.14em] text-slate-950 dark:text-white leading-none">
              ONENU STUDIO
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
              Live Canvas, Doc Studio, Meeting Notes &amp; Deep Research
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close ONENU Studio"
          className="min-h-[34px] min-w-[34px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-200 text-xs font-medium transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </header>

      {/* Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto scroll-thin">
        <div className="max-w-5xl mx-auto px-4 sm:px-7 py-5 sm:py-7 space-y-5">
          {/* Compact Primary Studios Grid */}
          <section aria-label="Studio tools" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {STUDIO_CARDS.map((card, idx) => {
              const Icon = card.icon;
              const count = counts[card.kind];
              return (
                <button
                  key={card.kind}
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchStudio(card.kind);
                  }}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className={`group relative text-left rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101622]/90 px-3.5 py-3.5 shadow-sm hover:shadow-md transition-all duration-150 hover:-translate-y-0.5 flex flex-col gap-2.5 animate-onenu-rise ${card.hoverBorder}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className={`w-8 h-8 rounded-lg ${card.iconBg} flex items-center justify-center shrink-0`}>
                      <Icon className={`w-4 h-4 ${card.accentText}`} />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {count > 0 && (
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                          {count}
                        </span>
                      )}
                      <ArrowUpRight className={`w-3.5 h-3.5 ${card.accentText} opacity-75 group-hover:opacity-100 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5`} />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-display text-[14px] font-semibold text-slate-950 dark:text-white leading-snug truncate">
                      {card.title}
                    </h3>
                    <p className="text-[11.5px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                      {card.tagline}
                    </p>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Unified Studio Library Row */}
          <section aria-label="Studio Library">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLibrary();
              }}
              className="w-full rounded-xl border border-slate-300/85 dark:border-slate-800 bg-white/95 dark:bg-[#101622]/85 hover:border-[#0F52BA]/50 dark:hover:border-[#60A5FA]/40 px-4 py-3 flex items-center justify-between gap-3 text-left shadow-sm hover:shadow transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#0F52BA]/12 dark:bg-[#3B82F6]/15 flex items-center justify-center shrink-0">
                  <FolderOpen className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-[13.5px] font-semibold text-slate-950 dark:text-white">
                      Studio Library
                    </h3>
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                      {items.length} saved
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-600 dark:text-slate-400 truncate">
                    Search, tag, duplicate, share &amp; download
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B47A9] dark:text-[#60A5FA] shrink-0">
                Open
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </button>
          </section>

          {/* Recent Work Shelf */}
          {recentItems.length > 0 && (
            <section aria-label="Recent work" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Recent Work</span>
                </div>
                {items.length > recentItems.length && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLibrary();
                    }}
                    className="text-xs font-medium text-[#0B47A9] dark:text-[#60A5FA] hover:underline"
                  >
                    View all ({items.length})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {recentItems.map((item) => {
                  const { Icon, cls } = getItemIcon(item.kind);
                  return (
                    <div
                      key={item.id}
                      className="group rounded-xl border border-slate-300/85 dark:border-slate-800 bg-white dark:bg-[#101622]/80 hover:border-slate-400 dark:hover:border-slate-700 p-3.5 flex flex-col justify-between gap-3 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenItem(item);
                        }}
                        className="text-left flex items-start gap-2.5 min-w-0"
                      >
                        <Icon className={`w-4 h-4 ${cls} shrink-0 mt-0.5`} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-slate-950 dark:text-slate-100 truncate group-hover:text-[#0B47A9] dark:group-hover:text-[#60A5FA] transition-colors">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 flex items-center justify-between gap-2">
                            <span>{getStudioKindLabel(item.kind)}</span>
                            <span className="tabular-nums">{formatHistoryDate(item.updatedAt)}</span>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-200/80 dark:border-slate-800/70">
                        {onDownloadItem && (
                          <button
                            type="button"
                            onClick={() => onDownloadItem(item)}
                            aria-label={`Download ${item.title}`}
                            title="Download"
                            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onShareItem && (
                          <button
                            type="button"
                            onClick={() => onShareItem(item)}
                            aria-label={`Share ${item.title}`}
                            title="Share link"
                            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteItem && (
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            aria-label={`Delete ${item.title}`}
                            title="Delete"
                            className="p-1.5 rounded-lg text-slate-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
