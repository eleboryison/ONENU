import type { StudioHistoryItem, StudioItemKind } from '../types/chat';
import { saveAllVaultItems } from './offlineVault';

const STORAGE_KEY = 'onenu_studio_history_v1';
const MAX_LOCAL_ITEMS = 80;

export function loadLocalStudioHistory(): StudioHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StudioHistoryItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.kind === 'string' && item.payload)
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function saveLocalStudioHistory(items: StudioHistoryItem[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = [...items]
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_LOCAL_ITEMS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota overflow (IndexedDB vault handles larger payloads)
  }
  void saveAllVaultItems(trimmed);
}

export function mergeStudioHistories(
  localItems: StudioHistoryItem[],
  cloudItems: StudioHistoryItem[]
): StudioHistoryItem[] {
  const byId = new Map<string, StudioHistoryItem>();
  for (const item of localItems) {
    byId.set(item.id, item);
  }
  for (const item of cloudItems) {
    const existing = byId.get(item.id);
    if (!existing || (item.updatedAt || 0) >= (existing.updatedAt || 0)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function formatHistoryDate(ts: number): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function getStudioKindLabel(kind: StudioItemKind): string {
  if (kind === 'slides') return 'Live Canvas';
  if (kind === 'document') return 'Doc Studio';
  if (kind === 'meeting') return 'Meeting Notes';
  return 'Deep Research';
}
