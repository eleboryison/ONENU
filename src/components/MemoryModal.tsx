import React, { useEffect, useState } from 'react';
import { ArrowLeft, Pin, Plus, Trash2, X } from 'lucide-react';
import type { PinnedMemory, Workspace } from '../types/chat';

interface MemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  memories: PinnedMemory[];
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onAddMemory: (fact: string, workspaceId: string) => void;
  onDeleteMemory: (id: string) => void;
}

export function MemoryModal({
  isOpen,
  onClose,
  onBack,
  memories,
  workspaces,
  activeWorkspaceId,
  onAddMemory,
  onDeleteMemory,
}: MemoryModalProps) {
  const [fact, setFact] = useState('');
  const [scope, setScope] = useState<string>('all');

  useEffect(() => {
    if (!isOpen) return;
    setScope(activeWorkspaceId === 'all' ? 'all' : activeWorkspaceId);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeWorkspaceId, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fact.trim();
    if (!trimmed) return;
    onAddMemory(trimmed, scope);
    setFact('');
  };

  const getWorkspaceLabel = (wsId: string) => {
    if (wsId === 'all') return 'All workspaces';
    if (wsId === 'general') return 'General';
    return workspaces.find((w) => w.id === wsId)?.name || 'Workspace';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-modal-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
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
            <Pin className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
            <h2
              id="memory-modal-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              Pinned memory
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pinned memory"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 scroll-thin pb-safe">
          <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
            ONENU automatically learns key projects, goals, deadlines, and preferences as you chat—and you can pin or remove facts anytime.
          </p>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <textarea
              rows={2}
              maxLength={400}
              value={fact}
              onChange={(e) => setFact(e.target.value)}
              placeholder="e.g. I live in London, prefer metric units, and write code in TypeScript."
              aria-label="New pinned fact"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3.5 py-2.5 text-[13.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60 resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                aria-label="Memory workspace scope"
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-3 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All workspaces</option>
                <option value="general">General</option>
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={!fact.trim()}
                className="min-h-[38px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-xs font-medium transition-colors disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pin fact</span>
              </button>
            </div>
          </form>

          {memories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 py-8 px-4 text-center">
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                No pinned facts yet. Add one above or pin any helpful answer directly from chat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {memories.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-start justify-between gap-3 bg-white dark:bg-[#131922]"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                      {item.fact}
                    </p>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1">
                      {getWorkspaceLabel(item.workspaceId)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(item.id)}
                    aria-label="Delete pinned fact"
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
