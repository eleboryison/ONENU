import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  FileCode,
  FileImage,
  FileText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SavedFile } from '../types/chat';
import { formatFileSize } from '../utils/filesDb';

interface FilesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  files: SavedFile[];
  isUploading: boolean;
  uploadError: string | null;
  onUploadFiles: (fileList: FileList | File[]) => void;
  onToggleFile: (id: string) => void;
  onDeleteFile: (id: string) => void;
  onAskAboutFile: (file: SavedFile) => void;
  onClearError: () => void;
}

function FileKindIcon({ kind }: { kind: SavedFile['kind'] }) {
  if (kind === 'image') {
    return <FileImage className="w-4 h-4 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />;
  }
  if (kind === 'pdf') {
    return <FileText className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
  }
  return <FileCode className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />;
}

export function FilesDrawer({
  isOpen,
  onClose,
  onBack,
  files,
  isUploading,
  uploadError,
  onUploadFiles,
  onToggleFile,
  onDeleteFile,
  onAskAboutFile,
  onClearError,
}: FilesDrawerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [viewingFile, setViewingFile] = useState<SavedFile | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setViewingFile(null);
      setDragging(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewingFile) {
          setViewingFile(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, viewingFile, onClose]);

  if (!isOpen) return null;

  const activeCount = files.filter((f) => f.enabled).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="files-drawer-title"
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.yaml,.yml,.log,.html,.htm,.css,.js,.jsx,.ts,.tsx,.py,.sql,.rtf,image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <div
        className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 h-14 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => (viewingFile ? setViewingFile(null) : (onBack ?? onClose)())}
              aria-label={viewingFile ? 'Back to files' : 'Back'}
              className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <h2
              id="files-drawer-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              {viewingFile ? viewingFile.name : 'AI Files'}
            </h2>
            {!viewingFile && files.length > 0 && (
              <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                · {activeCount} active
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close files"
              className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {viewingFile ? (
          <div className="flex-1 overflow-y-auto scroll-thin p-5 pb-safe">
            {viewingFile.kind === 'image' && viewingFile.previewUrl ? (
              <img
                src={viewingFile.previewUrl}
                alt={viewingFile.name}
                className="max-h-[60dvh] mx-auto rounded-xl object-contain border border-slate-200 dark:border-slate-800"
              />
            ) : viewingFile.kind === 'text' ? (
              <pre className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 text-[12.5px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap break-words scroll-thin">
                {viewingFile.textContent}
              </pre>
            ) : (
              <div className="py-12 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {viewingFile.name}
                </p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                  PDF document ({formatFileSize(viewingFile.size)}). ONENU reads this PDF directly when it is toggled on in chat.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto scroll-thin p-5 space-y-4 pb-safe">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer?.files?.length) {
                  onUploadFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-2xl border border-dashed p-5 text-center transition-colors ${
                dragging
                  ? 'border-[#0F52BA] bg-[#0F52BA]/7 dark:border-[#60A5FA] dark:bg-[#60A5FA]/10'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#131922]/60'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mx-auto mb-3 text-slate-600 dark:text-slate-300">
                <Upload className="w-4 h-4" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Upload files for ONENU to remember
              </p>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                PDFs (up to 5 MB), text, notes, CSV, JSON, code files, and images. Saved privately in your browser.
              </p>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => inputRef.current?.click()}
                className="mt-4 min-h-[40px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-[13.5px] font-medium transition-colors disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                <span>{isUploading ? 'Saving…' : 'Choose files'}</span>
              </button>
            </div>

            {uploadError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/35 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
              >
                <span className="leading-relaxed">{uploadError}</span>
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Dismiss error"
                  className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/40 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Saved File List */}
            {files.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
                No files saved yet. Upload documents once and ONENU can reference them across your chats.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                  <span>Saved library</span>
                  <span>Toggle to use in chat</span>
                </div>
                <ul className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden bg-white dark:bg-[#131922]">
                  {files.map((file) => (
                    <li
                      key={file.id}
                      className="px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileKindIcon kind={file.kind} />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                            {file.name}
                          </div>
                          <div className="text-[11.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 tabular-nums">
                            <span>{file.kind.toUpperCase()}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatFileSize(file.size)}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => onAskAboutFile(file)}
                              className="text-[#0F52BA] dark:text-[#60A5FA] hover:underline font-medium"
                            >
                              Ask AI
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewingFile(file)}
                          aria-label={`Preview ${file.name}`}
                          title="Preview"
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFile(file.id)}
                          aria-label={`Delete ${file.name}`}
                          title="Delete"
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:text-slate-500 dark:hover:text-red-400 dark:hover:bg-red-950/50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={file.enabled}
                          aria-label={`Use ${file.name} in chat`}
                          onClick={() => onToggleFile(file.id)}
                          className={`relative ml-1 inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                            file.enabled
                              ? 'bg-[#0F52BA] dark:bg-[#2563EB]'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                              file.enabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
