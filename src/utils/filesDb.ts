import type { SavedFile } from '../types/chat';
import { fileToChatImage, makeId } from './media';

const DB_NAME = 'onenu_files_db';
const DB_VERSION = 1;
const STORE_NAME = 'files';

const MAX_TEXT_BYTES = 2 * 1024 * 1024; // 2 MB raw text file limit
const MAX_STORED_TEXT_CHARS = 120_000; // Trim ultra-long text cleanly for model context
const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB PDF limit

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'xml',
  'yaml',
  'yml',
  'log',
  'html',
  'htm',
  'css',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'c',
  'cpp',
  'h',
  'sql',
  'sh',
  'ini',
  'toml',
  'rtf',
]);

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('File storage is not available in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open file storage.'));
  });
}

export async function getAllSavedFiles(): Promise<SavedFile[]> {
  try {
    const db = await openDb();
    return await new Promise<SavedFile[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as SavedFile[]) : [];
        items.sort((a, b) => b.addedAt - a.addedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function putSavedFile(file: SavedFile): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(file);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save file.'));
  });
}

export async function deleteSavedFile(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not delete file.'));
  });
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isTextFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    mime === 'application/typescript'
  ) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return TEXT_EXTENSIONS.has(ext);
}

export async function processUploadedFile(file: File): Promise<SavedFile> {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (mime.startsWith('image/')) {
    const img = await fileToChatImage(file, 'upload');
    return {
      id: makeId(),
      name: file.name,
      mimeType: img.mimeType,
      size: file.size,
      kind: 'image',
      data: img.data,
      previewUrl: img.previewUrl,
      enabled: true,
      addedAt: Date.now(),
    };
  }

  if (mime === 'application/pdf' || ext === 'pdf') {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`"${file.name}" is larger than 5 MB. Please upload a smaller PDF.`);
    }
    const base64 = await readAsBase64(file);
    return {
      id: makeId(),
      name: file.name,
      mimeType: 'application/pdf',
      size: file.size,
      kind: 'pdf',
      data: base64,
      enabled: true,
      addedAt: Date.now(),
    };
  }

  if (isTextFile(file)) {
    if (file.size > MAX_TEXT_BYTES) {
      throw new Error(`"${file.name}" is larger than 2 MB. Please upload a smaller text file.`);
    }
    const rawText = await file.text();
    const clipped =
      rawText.length > MAX_STORED_TEXT_CHARS
        ? `${rawText.slice(0, MAX_STORED_TEXT_CHARS)}\n\n[Truncated to fit chat context.]`
        : rawText;

    return {
      id: makeId(),
      name: file.name,
      mimeType: mime || 'text/plain',
      size: file.size,
      kind: 'text',
      textContent: clipped,
      enabled: true,
      addedAt: Date.now(),
    };
  }

  throw new Error(
    `Unsupported file type for "${file.name}". Upload a PDF, image, or text file (.txt, .md, .csv, .json, or code).`
  );
}
