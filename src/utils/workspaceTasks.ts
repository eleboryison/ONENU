import type { WorkspaceTask } from '../types/chat';

const STORAGE_KEY = 'onenu_workspace_tasks_v1';

export function loadLocalWorkspaceTasks(): WorkspaceTask[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is WorkspaceTask => Boolean(t && typeof t.id === 'string' && typeof t.title === 'string'))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function saveLocalWorkspaceTasks(tasks: WorkspaceTask[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.slice(0, 150)));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeWorkspaceTasks(local: WorkspaceTask[], cloud: WorkspaceTask[]): WorkspaceTask[] {
  const map = new Map<string, WorkspaceTask>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of cloud) {
    const existing = map.get(item.id);
    if (!existing || (item.updatedAt || 0) >= (existing.updatedAt || 0)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}
