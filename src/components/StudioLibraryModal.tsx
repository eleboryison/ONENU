import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Mic,
  Plus,
  Presentation,
  Search,
  Share2,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { StudioHistoryItem, StudioItemKind } from '../types/chat';

interface StudioLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: StudioHistoryItem[];
  onOpenItem: (item: StudioHistoryItem) => void;
  onDownloadItem: (item: StudioHistoryItem) => void;
  onDeleteItem: (itemId: string) => void;
  onDuplicateItem: (item: StudioHistoryItem) => void;
  onUpdateTags: (itemId: string, tags: string[]) => void;
  onShareItem?: (item: StudioHistoryItem) => void;
  onCreateNew: (kind: StudioItemKind) => void;
}

const KIND_META: Record<
  StudioItemKind,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
    shareable: boolean;
  }
> = {
  slides: {
    label: 'Live Canvas',
    icon: Presentation,
    badgeClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-200 border-indigo-500/20',
    shareable: true,
  },
  document: {
    label: 'Doc Studio',
    icon: FileText,
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-200 border-sky-500/20',
    shareable: true,
  },
  meeting: {
    label: 'Meeting Notes',
    icon: Mic,
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-200 border-emerald-500/20',
    shareable: false,
  },
  research: {
    label: 'Deep Research',
    icon: BookOpen,
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-200 border-amber-500/20',
    shareable: true,
  },
};

function formatDate(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function StudioLibraryModal({
  isOpen,
  onClose,
  items,
  onOpenItem,
  onDownloadItem,
  onDeleteItem,
  onDuplicateItem,
  onUpdateTags,
  onShareItem,
  onCreateNew,
}: StudioLibraryModalProps) {
  const [kindFilter, setKindFilter] = useState<'all' | StudioItemKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [editingTagItemId, setEditingTagItemId] = useState<string | null>(null);
  const [newTagText, setNewTagText] = useState('');

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const raw of item.tags || []) {
        const tag = raw.trim();
        if (!tag) continue;
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t);
  }, [items]);

  const countsByKind = useMemo(() => {
    const out: Record<'all' | StudioItemKind, number> = {
      all: items.length,
      slides: 0,
      document: 0,
      meeting: 0,
      research: 0,
    };
    for (const item of items) {
      out[item.kind] = (out[item.kind] || 0) + 1;
    }
    return out;
  }, [items]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (selectedTag && !(item.tags || []).includes(selectedTag)) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${(item.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, kindFilter, searchQuery, selectedTag]);

  if (!isOpen) return null;

  const handleAddTag = (item: StudioHistoryItem) => {
    const clean = newTagText.trim().replace(/,/g, '').slice(0, 32);
    if (!clean) return;
    const existing = item.tags || [];
    if (!existing.includes(clean) && existing.length < 12) {
      onUpdateTags(item.id, [...existing, clean]);
    }
    setNewTagText('');
    setEditingTagItemId(null);
  };

  const handleRemoveTag = (item: StudioHistoryItem, tagToRemove: string) => {
    const next = (item.tags || []).filter((t) => t !== tagToRemove);
    onUpdateTags(item.id, next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-6 onenu-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Onenu Studio Library"
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] text-slate-950 dark:text-slate-100 shadow-2xl overflow-hidden onenu-panel-enter">
        {/* Header */}
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <FolderOpen className="w-5 h-5 text-[#0B47A9] dark:text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-base sm:text-lg font-semibold truncate">
                  ONENU Studio Library
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                  <HardDrive className="w-3 h-3" />
                  Offline Vault Ready ({items.length})
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                Cached locally for offline presenting, search, tags &amp; quick export
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close library"
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Filter & Search Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 space-y-3 shrink-0 bg-slate-50/70 dark:bg-[#0F141C]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search titles, summaries, or tags…"
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D14] text-sm focus:outline-none focus:border-[#0F52BA]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Studio Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(['all', 'slides', 'document', 'meeting', 'research'] as const).map((k) => {
                const active = kindFilter === k;
                const label = k === 'all' ? 'All' : KIND_META[k].label.replace('Onenu ', '').replace(' Studio', '');
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#0F52BA] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}{' '}
                    <span className="opacity-70 tabular-nums">{countsByKind[k]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tag Filter Strip */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                  selectedTag === null
                    ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                All tags
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag((prev) => (prev === tag ? null : tag))}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                    selectedTag === tag
                      ? 'bg-[#0F52BA] text-white'
                      : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300/70 dark:hover:bg-slate-700'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Grid Body */}
        <div className="flex-1 overflow-y-auto p-5 scroll-thin">
          {filtered.length === 0 ? (
            <div className="py-14 text-center space-y-4">
              <FolderOpen className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-base font-semibold">
                  {items.length === 0 ? 'Your studio library is empty' : 'No matching items found'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {items.length === 0
                    ? 'Create slides, documents, meeting notes, or research dossiers and they will appear here automatically.'
                    : 'Try clearing your search or picking a different studio tab.'}
                </p>
              </div>
              {items.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {(['slides', 'document', 'meeting', 'research'] as StudioItemKind[]).map((k) => {
                    const Icon = KIND_META[k].icon;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          onClose();
                          onCreateNew(k);
                        }}
                        className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>New {KIND_META[k].label.replace('Onenu ', '').replace(' Studio', '')}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((item) => {
                const meta = KIND_META[item.kind];
                const Icon = meta.icon;
                const tags = item.tags || [];
                const isEditingTags = editingTagItemId === item.id;

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111722] p-4 flex flex-col justify-between gap-3 hover:border-[#0F52BA]/40 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {formatDate(item.updatedAt || item.createdAt)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onOpenItem(item);
                          onClose();
                        }}
                        className="text-left block w-full group"
                      >
                        <h3 className="font-display text-sm font-semibold leading-snug line-clamp-2 group-hover:text-[#0F52BA] dark:group-hover:text-sky-400 transition-colors">
                          {item.title}
                        </h3>
                        {item.summary && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                            {item.summary}
                          </p>
                        )}
                      </button>

                      {/* Tags row */}
                      <div className="flex items-center flex-wrap gap-1 pt-0.5">
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10.5px] text-slate-600 dark:text-slate-300"
                          >
                            <span>#{tag}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(item, tag)}
                              aria-label={`Remove tag ${tag}`}
                              className="hover:text-rose-500"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}

                        {isEditingTags ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleAddTag(item);
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            <input
                              autoFocus
                              type="text"
                              value={newTagText}
                              onChange={(e) => setNewTagText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingTagItemId(null);
                                  setNewTagText('');
                                }
                              }}
                              placeholder="tag name"
                              maxLength={32}
                              className="w-24 h-6 px-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#090D14] text-[11px] focus:outline-none focus:border-[#0F52BA]"
                            />
                            <button
                              type="submit"
                              className="h-6 px-1.5 rounded-md bg-[#0F52BA] text-white text-[10px] font-medium"
                            >
                              Add
                            </button>
                          </form>
                        ) : (
                          tags.length < 12 && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTagItemId(item.id);
                                setNewTagText('');
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[10.5px] text-slate-400 hover:text-[#0F52BA] hover:border-[#0F52BA] transition-colors"
                            >
                              <Plus className="w-2.5 h-2.5" />
                              <span>tag</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex items-center justify-between gap-1 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenItem(item);
                          onClose();
                        }}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[#0F52BA]/10 hover:bg-[#0F52BA]/20 text-[#0F52BA] dark:text-sky-300 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </button>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onDownloadItem(item)}
                          title="Download"
                          aria-label="Download item"
                          className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateItem(item)}
                          title="Duplicate"
                          aria-label="Duplicate item"
                          className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {meta.shareable && onShareItem && (
                          <button
                            type="button"
                            onClick={() => onShareItem(item)}
                            title="Create shareable read-only link"
                            aria-label="Share item"
                            className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0F52BA] dark:hover:text-sky-400 transition-colors"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          title="Delete"
                          aria-label="Delete item"
                          className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
