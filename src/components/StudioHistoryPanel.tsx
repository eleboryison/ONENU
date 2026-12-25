import React, { useMemo, useState } from 'react';
import { Clock, Download, ExternalLink, Search, Trash2, X } from 'lucide-react';
import type { StudioHistoryItem } from '../types/chat';
import { formatHistoryDate } from '../utils/studioHistory';

interface StudioHistoryPanelProps {
  title: string;
  items: StudioHistoryItem[];
  activeId?: string | null;
  darkSurface?: boolean;
  onClose?: () => void;
  onOpenItem: (item: StudioHistoryItem) => void;
  onDownloadItem?: (item: StudioHistoryItem) => void;
  onDeleteItem: (itemId: string) => void;
}

export function StudioHistoryPanel({
  title,
  items,
  activeId,
  darkSurface = false,
  onClose,
  onOpenItem,
  onDownloadItem,
  onDeleteItem,
}: StudioHistoryPanelProps) {
  const [queryText, setQueryText] = useState('');

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
    );
  }, [items, queryText]);

  const shellClass = darkSurface
    ? 'bg-[#0B111E] border-slate-800 text-slate-100'
    : 'bg-slate-50/90 dark:bg-[#0C1117] border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';

  const inputClass = darkSurface
    ? 'bg-[#070B14] border-slate-700 text-slate-100 placeholder:text-slate-500'
    : 'bg-white dark:bg-[#131922] border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400';

  const mutedClass = darkSurface
    ? 'text-slate-400'
    : 'text-slate-500 dark:text-slate-400';

  return (
    <aside
      className={`w-full sm:w-80 border-r ${shellClass} flex flex-col shrink-0 max-h-full z-20`}
      aria-label={title}
    >
      <div
        className={`h-12 px-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${
          darkSurface ? 'border-slate-800' : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
          <span className="text-xs font-semibold truncate">{title}</span>
          <span className={`text-[11px] tabular-nums ${mutedClass}`}>({items.length})</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className={`p-1 rounded-md transition-colors ${
              darkSurface
                ? 'hover:bg-slate-800 text-slate-400 hover:text-white'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {items.length > 0 && (
        <div className="p-2.5 border-b border-inherit shrink-0">
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedClass}`} />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search saved work…"
              className={`w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs focus:outline-none focus:border-[#0F52BA] ${inputClass}`}
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 scroll-thin">
        {filtered.length === 0 ? (
          <div className={`py-10 px-3 text-center text-xs leading-relaxed ${mutedClass}`}>
            {items.length === 0
              ? 'No saved work yet. Everything you create here is automatically saved to your history.'
              : 'No saved items match your search.'}
          </div>
        ) : (
          filtered.map((item) => {
            const isActive = item.id === activeId;
            return (
              <div
                key={item.id}
                className={`group rounded-xl border p-3 transition-colors space-y-1.5 ${
                  darkSurface
                    ? isActive
                      ? 'border-[#60A5FA]/60 bg-slate-800/80'
                      : 'border-slate-800 bg-[#0F172A]/80 hover:border-slate-700'
                    : isActive
                      ? 'border-[#0F52BA]/50 bg-blue-50/60 dark:bg-[#162032]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className="w-full text-left space-y-1 focus:outline-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold leading-snug line-clamp-2">
                      {item.title}
                    </span>
                    <span className={`text-[10.5px] whitespace-nowrap shrink-0 tabular-nums ${mutedClass}`}>
                      {formatHistoryDate(item.updatedAt)}
                    </span>
                  </div>
                  {item.summary && (
                    <p className={`text-[11px] leading-relaxed line-clamp-2 ${mutedClass}`}>
                      {item.summary}
                    </p>
                  )}
                </button>

                <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-500/15">
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                      darkSurface
                        ? 'text-sky-300 hover:bg-slate-700/70'
                        : 'text-[#0F52BA] dark:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open / Edit</span>
                  </button>
                  {onDownloadItem && (
                    <button
                      type="button"
                      onClick={() => onDownloadItem(item)}
                      title="Download"
                      aria-label={`Download ${item.title}`}
                      className={`p-1 rounded-md transition-colors ${
                        darkSurface
                          ? 'text-slate-300 hover:bg-slate-700/70 hover:text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    title="Delete from history"
                    aria-label={`Delete ${item.title}`}
                    className={`p-1 rounded-md transition-colors ${
                      darkSurface
                        ? 'text-slate-400 hover:bg-red-950/60 hover:text-red-300'
                        : 'text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
