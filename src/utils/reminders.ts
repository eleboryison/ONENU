import type { ReminderItem } from '../types/chat';

const REMINDERS_STORAGE_KEY = 'onenu_reminders_v1';

export function loadLocalReminders(): ReminderItem[] {
  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ReminderItem => Boolean(item && typeof item.id === 'string' && typeof item.title === 'string'))
      .sort((a, b) => a.dueAtMs - b.dueAtMs);
  } catch {
    return [];
  }
}

export function saveLocalReminders(items: ReminderItem[]): void {
  try {
    localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore storage errors
  }
}

export function mergeReminders(local: ReminderItem[], cloud: ReminderItem[]): ReminderItem[] {
  const byId = new Map<string, ReminderItem>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const item of cloud) {
    const existing = byId.get(item.id);
    if (!existing || (item.updatedAt ?? item.createdAt ?? 0) >= (existing.updatedAt ?? existing.createdAt ?? 0)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.dueAtMs - b.dueAtMs);
}

export function formatReminderDue(dueAtMs: number): { label: string; isOverdue: boolean; isDueSoon: boolean } {
  const now = Date.now();
  const diff = dueAtMs - now;
  const date = new Date(dueAtMs);
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (diff < -60_000) {
    const absMins = Math.round(Math.abs(diff) / 60_000);
    if (absMins < 60) return { label: `${absMins}m ago`, isOverdue: true, isDueSoon: true };
    const absHrs = Math.round(absMins / 60);
    if (absHrs < 24) return { label: `${absHrs}h ago`, isOverdue: true, isDueSoon: true };
    const absDays = Math.round(absHrs / 24);
    return { label: `${absDays}d ago`, isOverdue: true, isDueSoon: true };
  }

  if (diff <= 5 * 60_000) {
    return { label: 'Due now', isOverdue: false, isDueSoon: true };
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfDue = new Date(date);
  startOfDue.setHours(0, 0, 0, 0);
  const dayDiff = Math.round((startOfDue.getTime() - startOfToday.getTime()) / 86_400_000);

  if (dayDiff === 0) {
    return { label: `Today, ${timeStr}`, isOverdue: false, isDueSoon: diff <= 60 * 60_000 };
  }
  if (dayDiff === 1) {
    return { label: `Tomorrow, ${timeStr}`, isOverdue: false, isDueSoon: false };
  }
  return {
    label: `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`,
    isOverdue: false,
    isDueSoon: false,
  };
}
