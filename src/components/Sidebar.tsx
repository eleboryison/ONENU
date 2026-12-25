import React, { useMemo, useState } from 'react';
import {
  Bell,
  Blocks,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  ImagePlus,
  Info,
  Layers,
  ListTodo,
  Loader2,
  MessageSquarePlus,
  Palette,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Sunrise,
  Trash2,
  X,
} from 'lucide-react';
import { OnenuLogo, OnenuWordmark } from './OnenuLogo';
import { PWAInstallButton } from './PWAInstallButton';
import type { BrandFontPairing, ChatThread, Workspace } from '../types/chat';
import { getThreadSidebarCaption } from '../utils/threadCaption';
import {
  BRAND_PRESET_PALETTES,
  DEFAULT_BRAND_KIT,
  VALID_BRAND_FONTS,
  compressLogoFile,
  getWorkspaceLogo,
  saveWorkspaceLogo,
} from '../utils/brandStorage';

interface SidebarProps {
  threads: ChatThread[];
  activeThreadId: string | null;
  savedFileCount: number;
  memoryCount: number;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  isOpen: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onOpenFiles: () => void;
  onOpenMemory: () => void;
  onSelectThread: (id: string) => void;
  onDeleteThread: (id: string) => void;
  onTogglePinThread?: (id: string) => void;
  onRenameThread?: (id: string, title: string) => void;
  onOpenAbout: () => void;
  onOpenSettings: () => void;
  onSelectWorkspace: (id: string) => void;
  onCreateWorkspace: (
    name: string,
    instructions: string,
    brand?: {
      brandPrimary: string;
      brandAccent: string;
      brandFont: BrandFontPairing;
      brandTagline: string;
      logoDataUrl?: string;
    }
  ) => void;
  onUpdateWorkspace: (
    id: string,
    name: string,
    instructions: string,
    brand?: {
      brandPrimary: string;
      brandAccent: string;
      brandFont: BrandFontPairing;
      brandTagline: string;
      logoDataUrl?: string;
    }
  ) => void;
  onDeleteWorkspace: (id: string) => void;
  workspaceConnected: boolean;
  workspaceConnecting?: boolean;
  activePluginCount: number;
  onConnectWorkspace: () => void;
  onOpenWorkspaceHub: () => void;
  onOpenPlugins: () => void;
  dueReminderCount?: number;
  onOpenReminders?: () => void;
  openTaskCount?: number;
  onOpenTasks?: () => void;
  onOpenBriefing?: () => void;
}

function getBucket(ts: number): 'Today' | 'Yesterday' | 'Earlier' {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfYesterday) return 'Yesterday';
  return 'Earlier';
}

export function Sidebar({
  threads,
  activeThreadId,
  savedFileCount,
  memoryCount,
  workspaces,
  activeWorkspaceId,
  isOpen,
  onClose,
  onNewChat,
  onOpenFiles,
  onOpenMemory,
  onSelectThread,
  onDeleteThread,
  onTogglePinThread,
  onRenameThread,
  onOpenAbout,
  onOpenSettings,
  onSelectWorkspace,
  onCreateWorkspace,
  onUpdateWorkspace,
  onDeleteWorkspace,
  workspaceConnected,
  workspaceConnecting = false,
  activePluginCount,
  onConnectWorkspace,
  onOpenWorkspaceHub,
  onOpenPlugins,
  dueReminderCount = 0,
  onOpenReminders,
  openTaskCount = 0,
  onOpenTasks,
  onOpenBriefing,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [toolsOpen, setToolsOpen] = useState(true);
  const [wsEditorMode, setWsEditorMode] = useState<'none' | 'create' | 'edit'>('none');
  const [wsNameDraft, setWsNameDraft] = useState('');
  const [wsInstrDraft, setWsInstrDraft] = useState('');
  const [wsBrandOpen, setWsBrandOpen] = useState(false);
  const [wsBrandPrimary, setWsBrandPrimary] = useState(DEFAULT_BRAND_KIT.primaryColor);
  const [wsBrandAccent, setWsBrandAccent] = useState(DEFAULT_BRAND_KIT.accentColor);
  const [wsBrandFont, setWsBrandFont] = useState<BrandFontPairing>(DEFAULT_BRAND_KIT.fontPairing);
  const [wsBrandTagline, setWsBrandTagline] = useState('');
  const [wsBrandLogo, setWsBrandLogo] = useState<string | undefined>(undefined);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');

  const selectedCustomWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  );

  const scopedThreads = useMemo(() => {
    if (activeWorkspaceId === 'all') return threads;
    if (activeWorkspaceId === 'general') {
      return threads.filter((t) => !t.workspaceId || t.workspaceId === 'general');
    }
    return threads.filter((t) => t.workspaceId === activeWorkspaceId);
  }, [threads, activeWorkspaceId]);

  const { grouped, hiddenCount, totalNonPinned } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? scopedThreads.filter((t) => {
          const { title, preview } = getThreadSidebarCaption(t);
          return (
            title.toLowerCase().includes(q) ||
            preview.toLowerCase().includes(q) ||
            t.title.toLowerCase().includes(q) ||
            t.messages.some((m) => m.text.toLowerCase().includes(q))
          );
        })
      : scopedThreads;

    const pinnedItems = filtered
      .filter((t) => t.pinned)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const regularAll = filtered
      .filter((t) => !t.pinned)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    const DEFAULT_VISIBLE = 3;
    const isSearching = q.length > 0;
    const visibleRegular =
      isSearching || historyExpanded ? regularAll : regularAll.slice(0, DEFAULT_VISIBLE);
    const hidden = Math.max(0, regularAll.length - visibleRegular.length);

    const groups: Array<{ label: string; items: ChatThread[]; isPinned?: boolean }> = [];
    if (pinnedItems.length > 0) {
      groups.push({ label: 'Pinned', items: pinnedItems, isPinned: true });
    }

    const buckets: Array<{ label: string; items: ChatThread[] }> = [
      { label: 'Today', items: [] },
      { label: 'Yesterday', items: [] },
      { label: 'Earlier', items: [] },
    ];

    for (const thread of visibleRegular) {
      const bucket = getBucket(thread.updatedAt);
      const target = buckets.find((b) => b.label === bucket);
      if (target) target.items.push(thread);
    }

    for (const b of buckets) {
      if (b.items.length > 0) groups.push(b);
    }

    return {
      grouped: groups,
      hiddenCount: hidden,
      totalNonPinned: regularAll.length,
    };
  }, [scopedThreads, query, historyExpanded]);

  const commitRename = (threadId: string) => {
    const trimmed = editingTitleDraft.trim();
    if (trimmed && onRenameThread) {
      onRenameThread(threadId, trimmed);
    }
    setEditingThreadId(null);
    setEditingTitleDraft('');
  };

  const openCreateWorkspace = () => {
    setWsNameDraft('');
    setWsInstrDraft('');
    setWsBrandPrimary(DEFAULT_BRAND_KIT.primaryColor);
    setWsBrandAccent(DEFAULT_BRAND_KIT.accentColor);
    setWsBrandFont(DEFAULT_BRAND_KIT.fontPairing);
    setWsBrandTagline('');
    setWsBrandLogo(undefined);
    setWsBrandOpen(false);
    setWsEditorMode((prev) => (prev === 'create' ? 'none' : 'create'));
  };

  const openEditWorkspace = () => {
    if (!selectedCustomWorkspace) return;
    setWsNameDraft(selectedCustomWorkspace.name);
    setWsInstrDraft(selectedCustomWorkspace.instructions);
    setWsBrandPrimary(selectedCustomWorkspace.brandPrimary || DEFAULT_BRAND_KIT.primaryColor);
    setWsBrandAccent(selectedCustomWorkspace.brandAccent || DEFAULT_BRAND_KIT.accentColor);
    setWsBrandFont(selectedCustomWorkspace.brandFont || DEFAULT_BRAND_KIT.fontPairing);
    setWsBrandTagline(selectedCustomWorkspace.brandTagline || '');
    setWsBrandLogo(getWorkspaceLogo(selectedCustomWorkspace.id));
    setWsBrandOpen(false);
    setWsEditorMode((prev) => (prev === 'edit' ? 'none' : 'edit'));
  };

  const handleSaveWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    const name = wsNameDraft.trim();
    if (!name) return;
    const brandPayload = {
      brandPrimary: wsBrandPrimary,
      brandAccent: wsBrandAccent,
      brandFont: wsBrandFont,
      brandTagline: wsBrandTagline.trim().slice(0, 120),
      logoDataUrl: wsBrandLogo,
    };
    if (wsEditorMode === 'create') {
      onCreateWorkspace(name, wsInstrDraft.trim(), brandPayload);
    } else if (wsEditorMode === 'edit' && selectedCustomWorkspace) {
      saveWorkspaceLogo(selectedCustomWorkspace.id, wsBrandLogo);
      onUpdateWorkspace(selectedCustomWorkspace.id, name, wsInstrDraft.trim(), brandPayload);
    }
    setWsEditorMode('none');
  };

  const content = (
    <div className="flex flex-col h-full bg-[#F1F4F9] dark:bg-[#0D1218] border-r border-slate-200/95 dark:border-slate-800/90">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 h-14 px-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <OnenuLogo size={26} />
          <OnenuWordmark size="sm" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-950 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Action, Workspace Scope & Search */}
      <div className="px-3 pb-3 space-y-2 border-b border-slate-200/95 dark:border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onClose();
          }}
          title="New chat"
          aria-label="New chat"
          className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl bg-[#0F172A] text-white hover:bg-[#1E293B] shadow-sm dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] dark:focus-visible:ring-[#60A5FA]"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>New chat</span>
        </button>

        {/* Compact Workspace Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <div className="relative flex-1 min-w-0">
              <Layers className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={activeWorkspaceId}
                onChange={(e) => {
                  setWsEditorMode('none');
                  onSelectWorkspace(e.target.value);
                }}
                aria-label="Active workspace"
                className="w-full h-[34px] rounded-lg border border-slate-300/90 dark:border-slate-800 bg-white dark:bg-[#131922] pl-8 pr-2.5 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/35 dark:focus:ring-[#60A5FA]/35"
              >
                <option value="all">All workspaces</option>
                <option value="general">General</option>
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>
            {selectedCustomWorkspace && (
              <button
                type="button"
                onClick={openEditWorkspace}
                aria-label={`Edit ${selectedCustomWorkspace.name} workspace`}
                title="Edit workspace"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-950 hover:bg-white/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={openCreateWorkspace}
              aria-label="Create workspace"
              title="New workspace"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-950 hover:bg-white/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {wsEditorMode !== 'none' && (
            <form
              onSubmit={handleSaveWorkspace}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-2.5 space-y-2"
            >
              <input
                type="text"
                maxLength={48}
                value={wsNameDraft}
                onChange={(e) => setWsNameDraft(e.target.value)}
                placeholder="Workspace name (e.g. Work, Study)"
                aria-label="Workspace name"
                className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F141B] px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA]"
                required
              />
              <textarea
                rows={2}
                maxLength={2000}
                value={wsInstrDraft}
                onChange={(e) => setWsInstrDraft(e.target.value)}
                placeholder="Tailored instructions for this workspace..."
                aria-label="Workspace instructions"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F141B] p-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F52BA] resize-none"
              />
              <button
                type="button"
                onClick={() => setWsBrandOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0F141B] border border-slate-200 dark:border-slate-700 text-[11.5px] font-medium text-slate-700 dark:text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA]" />
                  <span>Brand Kit (Slides &amp; Docs)</span>
                </span>
                <span className="flex items-center gap-1">
                  <span
                    className="w-3 h-3 rounded-full border border-white/50"
                    style={{ backgroundColor: wsBrandPrimary }}
                  />
                  <span
                    className="w-3 h-3 rounded-full border border-white/50"
                    style={{ backgroundColor: wsBrandAccent }}
                  />
                </span>
              </button>

              {wsBrandOpen && (
                <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap gap-1.5">
                    {BRAND_PRESET_PALETTES.map((pal) => (
                      <button
                        key={pal.name}
                        type="button"
                        title={pal.name}
                        onClick={() => {
                          setWsBrandPrimary(pal.primary);
                          setWsBrandAccent(pal.accent);
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[10.5px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pal.primary }} />
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pal.accent }} />
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Primary</span>
                      <input
                        type="color"
                        value={wsBrandPrimary}
                        onChange={(e) => setWsBrandPrimary(e.target.value.toUpperCase())}
                        className="w-7 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Accent</span>
                      <input
                        type="color"
                        value={wsBrandAccent}
                        onChange={(e) => setWsBrandAccent(e.target.value.toUpperCase())}
                        className="w-7 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>
                  <select
                    value={wsBrandFont}
                    onChange={(e) => setWsBrandFont(e.target.value as BrandFontPairing)}
                    aria-label="Brand font pairing"
                    className="w-full h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F141B] px-2 text-[11.5px] text-slate-800 dark:text-slate-200"
                  >
                    {VALID_BRAND_FONTS.map((f) => (
                      <option key={f} value={f}>
                        Font: {f}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={120}
                    value={wsBrandTagline}
                    onChange={(e) => setWsBrandTagline(e.target.value)}
                    placeholder="Footer tagline (optional)"
                    className="w-full h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F141B] px-2 text-[11.5px] text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0F52BA] dark:text-[#60A5FA] cursor-pointer hover:underline">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{wsBrandLogo ? 'Change logo' : 'Upload logo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const compressed = await compressLogoFile(file);
                            setWsBrandLogo(compressed);
                          } catch {
                            // ignore invalid logo
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {wsBrandLogo && (
                      <button
                        type="button"
                        onClick={() => setWsBrandLogo(undefined)}
                        className="text-[11px] text-red-600 dark:text-red-400 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between gap-1.5">
                {wsEditorMode === 'edit' && selectedCustomWorkspace ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteWorkspace(selectedCustomWorkspace.id);
                      setWsEditorMode('none');
                    }}
                    className="h-7 px-2 rounded-lg text-[11.5px] font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setWsEditorMode('none')}
                    className="h-7 px-2 rounded-lg text-[11.5px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!wsNameDraft.trim()}
                    className="h-7 px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-[11.5px] font-medium disabled:opacity-50"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {scopedThreads.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search chats"
              className="w-full h-[34px] pl-8 pr-3 rounded-lg bg-white dark:bg-[#131922] border border-slate-300/90 dark:border-slate-800 text-[12.5px] text-slate-950 dark:text-slate-200 placeholder:text-slate-500 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/35 dark:focus:ring-[#60A5FA]/35 focus:border-[#0F52BA] dark:focus:border-[#60A5FA]"
            />
          </div>
        )}
      </div>

      {/* Scrollable Chat History */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 scroll-thin">
        {grouped.length === 0 ? (
          <p className="px-3 py-8 text-[12.5px] text-slate-600 dark:text-slate-400 text-center leading-relaxed">
            {query.trim()
              ? 'No chats match your search.'
              : activeWorkspaceId !== 'all'
                ? 'No chats in this workspace yet.'
                : 'Your conversations sync across your signed-in devices.'}
          </p>
        ) : (
          <div className="space-y-4 pb-2">
            {grouped.map((group) => (
              <div key={group.label}>
                <div className="px-2 pb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-500">
                  {group.isPinned && <Pin className="w-3 h-3 text-[#0B47A9] dark:text-[#60A5FA]" />}
                  <span>{group.label}</span>
                </div>
                <ul className="space-y-0.5">
                  {group.items.map((thread) => {
                    const isActive = thread.id === activeThreadId;
                    const isEditing = editingThreadId === thread.id;
                    const { title, preview } = getThreadSidebarCaption(thread);
                    return (
                      <li key={thread.id} className="group relative">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename(thread.id);
                            }}
                            className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white dark:bg-[#131922] ring-1 ring-[#0F52BA] dark:ring-[#60A5FA]"
                          >
                            <input
                              type="text"
                              value={editingTitleDraft}
                              onChange={(e) => setEditingTitleDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingThreadId(null);
                                  setEditingTitleDraft('');
                                }
                              }}
                              autoFocus
                              maxLength={80}
                              aria-label="Rename chat"
                              className="flex-1 min-w-0 bg-transparent text-[12.5px] font-medium text-slate-950 dark:text-slate-100 focus:outline-none px-1"
                            />
                            <button
                              type="submit"
                              aria-label="Save chat title"
                              className="w-6 h-6 flex items-center justify-center rounded text-[#0B47A9] dark:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel rename"
                              onClick={() => {
                                setEditingThreadId(null);
                                setEditingTitleDraft('');
                              }}
                              className="w-6 h-6 flex items-center justify-center rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectThread(thread.id);
                                onClose();
                              }}
                              title={preview ? `${title} · ${preview}` : title}
                              className={`w-full min-h-[42px] pr-[76px] pl-2.5 py-1.5 text-left rounded-lg transition-colors ${
                                isActive
                                  ? 'bg-white text-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/90 dark:bg-slate-800/90 dark:text-slate-50 dark:shadow-none dark:ring-0'
                                  : 'text-slate-900 hover:bg-white/75 dark:text-slate-300 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <div className="text-[12.5px] font-medium leading-snug truncate">
                                {title}
                              </div>
                              {preview && (
                                <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug truncate mt-0.5">
                                  {preview}
                                </div>
                              )}
                            </button>
                            <div
                              className={`absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 transition-opacity ${
                                isActive
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                              }`}
                            >
                              {onTogglePinThread && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onTogglePinThread(thread.id);
                                  }}
                                  title={thread.pinned ? 'Unpin chat' : 'Pin chat'}
                                  aria-label={thread.pinned ? `Unpin ${title}` : `Pin ${title}`}
                                  className={`w-6 h-6 flex items-center justify-center rounded-md transition-colors ${
                                    thread.pinned
                                      ? 'text-[#0B47A9] dark:text-[#60A5FA] hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700/70'
                                  }`}
                                >
                                  {thread.pinned ? (
                                    <PinOff className="w-3 h-3" />
                                  ) : (
                                    <Pin className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                              {onRenameThread && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingThreadId(thread.id);
                                    setEditingTitleDraft(thread.title || title);
                                  }}
                                  title="Rename chat"
                                  aria-label={`Rename ${title}`}
                                  className="w-6 h-6 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700/70 transition-colors"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteThread(thread.id);
                                }}
                                title="Delete chat"
                                aria-label={`Delete ${title}`}
                                className="w-6 h-6 flex items-center justify-center rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/50 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {!query.trim() && (hiddenCount > 0 || (historyExpanded && totalNonPinned > 3)) && (
              <button
                type="button"
                onClick={() => setHistoryExpanded((prev) => !prev)}
                className="w-full py-2 px-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 text-[12px] font-medium text-slate-700 hover:text-slate-950 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80 transition-colors"
              >
                {historyExpanded ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5 rotate-180 transition-transform" />
                    <span>Show less</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5 transition-transform" />
                    <span>Show more ({hiddenCount})</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Organized Library & Integrations Dock */}
      <div className="border-t border-slate-200/95 dark:border-slate-800/90 shrink-0">
        <button
          type="button"
          onClick={() => setToolsOpen((prev) => !prev)}
          aria-expanded={toolsOpen}
          className="w-full px-3.5 py-2 flex items-center justify-between text-[11.5px] font-semibold text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <span>Library &amp; Integrations</span>
            {!toolsOpen && dueReminderCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold tabular-nums leading-none">
                {dueReminderCount}
              </span>
            )}
          </span>
          {toolsOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {toolsOpen && (
          <div className="px-2 pb-2 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onOpenFiles();
                onClose();
              }}
              className="w-full min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <FolderOpen className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                <span className="truncate">AI Files</span>
              </span>
              {savedFileCount > 0 && (
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                  {savedFileCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenMemory();
                onClose();
              }}
              className="w-full min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                <span className="truncate">Memory</span>
              </span>
              {memoryCount > 0 && (
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                  {memoryCount}
                </span>
              )}
            </button>

            {onOpenBriefing && (
              <button
                type="button"
                onClick={() => {
                  onOpenBriefing();
                  onClose();
                }}
                className="w-full min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Sunrise className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
                  <span className="truncate">Daily Briefing</span>
                </span>
              </button>
            )}

            {onOpenTasks && (
              <button
                type="button"
                onClick={() => {
                  onOpenTasks();
                  onClose();
                }}
                className="w-full min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <ListTodo className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                  <span className="truncate">Project Tasks</span>
                </span>
                {openTaskCount > 0 && (
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                    {openTaskCount}
                  </span>
                )}
              </button>
            )}

            {onOpenReminders && (
              <button
                type="button"
                onClick={() => {
                  onOpenReminders();
                  onClose();
                }}
                className="w-full min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Bell
                    className={`w-3.5 h-3.5 shrink-0 ${
                      dueReminderCount > 0
                        ? 'text-amber-600'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">Check-ins &amp; Follow-ups</span>
                </span>
                {dueReminderCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                    {dueReminderCount}
                  </span>
                )}
              </button>
            )}

            <div className="min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors">
              <button
                type="button"
                onClick={() => {
                  onOpenWorkspaceHub();
                  onClose();
                }}
                className="flex-1 min-w-0 py-1 flex items-center gap-2 text-left text-[12.5px] font-medium text-slate-900 dark:text-slate-200"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
                <span className="truncate">Google Workspace</span>
              </button>
              {workspaceConnected ? (
                <button
                  type="button"
                  onClick={() => {
                    onOpenWorkspaceHub();
                    onClose();
                  }}
                  className="text-[11px] font-semibold text-[#0B47A9] dark:text-[#93C5FD] hover:underline shrink-0 whitespace-nowrap"
                >
                  Open
                </button>
              ) : (
                <button
                  type="button"
                  disabled={workspaceConnecting}
                  onClick={onConnectWorkspace}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B47A9] dark:text-[#93C5FD] hover:underline shrink-0 whitespace-nowrap disabled:opacity-60"
                >
                  {workspaceConnecting && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{workspaceConnecting ? 'Connecting…' : 'Connect'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenPlugins();
                onClose();
              }}
              className="w-full min-h-[34px] px-2.5 flex items-center justify-between gap-2 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800/70 text-[12.5px] font-medium text-slate-900 dark:text-slate-200 transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Blocks className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                <span className="truncate">Plugins</span>
              </span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                {activePluginCount}
              </span>
            </button>

            <div className="pt-1">
              <PWAInstallButton variant="sidebar" />
            </div>
          </div>
        )}
      </div>

      {/* Compact Utility Footer */}
      <div className="px-2.5 py-2 border-t border-slate-200/95 dark:border-slate-800/90 shrink-0 pb-safe grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => {
            onOpenAbout();
            onClose();
          }}
          className="min-h-[38px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 hover:text-slate-950 hover:bg-white/85 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Info className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
          <span>About</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onClose();
          }}
          className="min-h-[38px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 hover:text-slate-950 hover:bg-white/85 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Settings className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-full">{content}</aside>

      {/* Mobile slide-over drawer */}
      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px] onenu-backdrop-enter"
          />
          <div className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-xl onenu-panel-enter">{content}</div>
        </div>
      )}
    </>
  );
}
