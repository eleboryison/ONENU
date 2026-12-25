import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ListTodo, Plus, Trash2, X } from 'lucide-react';
import type { Workspace, WorkspaceTask } from '../types/chat';

interface WorkspaceTasksModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  tasks: WorkspaceTask[];
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onAddTask: (title: string, workspaceId: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onFocusTaskInChat: (task: WorkspaceTask, workspaceName: string) => void;
}

export function WorkspaceTasksModal({
  isOpen,
  onClose,
  onBack,
  tasks,
  workspaces,
  activeWorkspaceId,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onFocusTaskInChat,
}: WorkspaceTasksModalProps) {
  const [selectedWsId, setSelectedWsId] = useState<string>('general');
  const [draftTitle, setDraftTitle] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedWsId(activeWorkspaceId === 'all' ? 'general' : activeWorkspaceId);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeWorkspaceId, onClose]);

  const workspaceLabel = useMemo(() => {
    if (selectedWsId === 'all') return 'All workspaces';
    if (selectedWsId === 'general') return 'General';
    return workspaces.find((w) => w.id === selectedWsId)?.name || 'Workspace';
  }, [selectedWsId, workspaces]);

  const visibleTasks = useMemo(() => {
    const list =
      selectedWsId === 'all'
        ? tasks
        : tasks.filter((t) => t.workspaceId === selectedWsId);
    return [...list].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [tasks, selectedWsId]);

  const openCount = useMemo(() => visibleTasks.filter((t) => !t.done).length, [visibleTasks]);

  if (!isOpen) return null;

  const getWsName = (wsId: string) => {
    if (wsId === 'general') return 'General';
    return workspaces.find((w) => w.id === wsId)?.name || 'Workspace';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftTitle.trim();
    if (!cleaned) return;
    const targetWs = selectedWsId === 'all' ? 'general' : selectedWsId;
    onAddTask(cleaned, targetWs);
    setDraftTitle('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-tasks-title"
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
            <ListTodo className="w-4 h-4 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
            <h2
              id="workspace-tasks-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              Project Tasks
            </h2>
            {openCount > 0 && (
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {openCount} open
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project tasks"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 scroll-thin pb-safe">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              ONENU uses open tasks in <span className="font-medium text-slate-700 dark:text-slate-200">{workspaceLabel}</span> to ask what you want to focus on.
            </p>
            <select
              value={selectedWsId}
              onChange={(e) => setSelectedWsId(e.target.value)}
              aria-label="Filter tasks by workspace"
              className="h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0 focus:outline-none"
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

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={180}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={`Add task to ${selectedWsId === 'all' ? 'General' : workspaceLabel}...`}
              aria-label="New project task"
              className="flex-1 h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-3.5 text-[13.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0F52BA]/60 dark:focus:border-[#60A5FA]/60"
            />
            <button
              type="submit"
              disabled={!draftTitle.trim()}
              className="h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-xs font-medium transition-colors disabled:opacity-50 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          {visibleTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 py-8 px-4 text-center">
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                No project tasks in {workspaceLabel} yet. Add a task above to track milestones and focus sessions.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {visibleTasks.map((task) => {
                const wsName = getWsName(task.workspaceId);
                return (
                  <li
                    key={task.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 bg-white dark:bg-[#131922]"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={task.done}
                      onClick={() => onToggleTask(task.id)}
                      className="flex-1 min-w-0 flex items-start gap-2.5 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 w-[18px] h-[18px] rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          task.done
                            ? 'bg-[#0F52BA] border-[#0F52BA] dark:bg-[#2563EB] dark:border-[#2563EB] text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F141B]'
                        }`}
                      >
                        {task.done && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-[13.5px] leading-snug break-words ${
                            task.done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </p>
                        {selectedWsId === 'all' && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {wsName}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {!task.done && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onFocusTaskInChat(task, wsName);
                          }}
                          title="Focus on this task in chat"
                          aria-label={`Focus on ${task.title}`}
                          className="h-7 px-2 inline-flex items-center gap-1 rounded-lg text-[11.5px] font-medium text-[#0F52BA] dark:text-[#93C5FD] hover:bg-[#0F52BA]/10 dark:hover:bg-[#60A5FA]/15 transition-colors whitespace-nowrap"
                        >
                          <span>Focus</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete task ${task.title}`}
                        className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
