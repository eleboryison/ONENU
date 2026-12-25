import type { StudioHistoryItem } from '../types/chat';

const DB_NAME = 'onenu_studio_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'items';
const FALLBACK_KEY = 'onenu_studio_vault_fallback_v1';

function canUseIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline vault'));
  });
}

function readFallback(): StudioHistoryItem[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallback(items: StudioHistoryItem[]): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadVaultItems(): Promise<StudioHistoryItem[]> {
  if (typeof window === 'undefined') return [];
  if (!canUseIndexedDB()) {
    return readFallback();
  }
  try {
    const db = await openVaultDB();
    return await new Promise<StudioHistoryItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as StudioHistoryItem[]) : [];
        db.close();
        resolve(
          list
            .filter((item) => Boolean(item && item.id && item.payload))
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        );
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to read vault'));
      };
    });
  } catch {
    return readFallback();
  }
}

export async function saveVaultItem(item: StudioHistoryItem): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!canUseIndexedDB()) {
    const current = readFallback().filter((i) => i.id !== item.id);
    writeFallback([item, ...current]);
    return;
  }
  try {
    const db = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to save vault item'));
      };
    });
  } catch {
    const current = readFallback().filter((i) => i.id !== item.id);
    writeFallback([item, ...current]);
  }
}

export async function saveAllVaultItems(items: StudioHistoryItem[]): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!canUseIndexedDB()) {
    writeFallback(items);
    return;
  }
  try {
    const db = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const item of items) {
        if (item && item.id && item.payload) {
          store.put(item);
        }
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to sync vault'));
      };
    });
  } catch {
    writeFallback(items);
  }
}

export async function deleteVaultItem(id: string): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!canUseIndexedDB()) {
    writeFallback(readFallback().filter((i) => i.id !== id));
    return;
  }
  try {
    const db = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to delete vault item'));
      };
    });
  } catch {
    writeFallback(readFallback().filter((i) => i.id !== id));
  }
}
