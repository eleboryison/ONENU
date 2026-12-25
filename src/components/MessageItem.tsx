import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Mail,
  MoreHorizontal,
  PanelRightOpen,
  Pin,
  Presentation,
  RefreshCw,
  RotateCcw,
  Share2,
  Smartphone,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import type { ChatImage, ChatMessage } from '../types/chat';
import { stripDocumentCardMarkers } from '../utils/documentCards';
import {
  deriveCoPilotAction,
  splitNextStepMetadata,
  type CoPilotPillAction,
} from '../utils/messageEnhancers';
import { copyTextToClipboard, formatShortTime, getHostname } from '../utils/media';
import { MarkdownContent } from './MarkdownContent';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
  streamingStatus?: string;
  isSpeaking?: boolean;
  isLoadingSpeech?: boolean;
  onToggleSpeak?: (message: ChatMessage) => void;
  onRetry?: () => void;
  onPreviewImage: (img: ChatImage) => void;
  onToggleStep?: (messageId: string, stepKey: string, defaultChecked: boolean) => void;
  onOpenCanvas?: (message: ChatMessage) => void;
  onSaveToDocs?: (message: ChatMessage) => void;
  onDraftInGmail?: (message: ChatMessage) => void;
  onCreateCalendarEvent?: (message: ChatMessage) => void;
  onPinMemory?: (message: ChatMessage) => void;
  onSendToDevice?: (message: ChatMessage) => void;
  onExportDocument?: (message: ChatMessage) => void;
  onMakeSlides?: (message: ChatMessage) => void;
  previousUserText?: string;
  onFeedback?: (messageId: string, feedback: 'up' | 'down' | null) => void;
  onRegenerate?: () => void;
  onShareMessage?: (message: ChatMessage) => void;
  onCoPilotAction?: (action: CoPilotPillAction, message: ChatMessage) => void;
}

export function MessageItem({
  message,
  isStreaming = false,
  streamingStatus = '',
  isSpeaking = false,
  isLoadingSpeech = false,
  onToggleSpeak,
  onRetry,
  onPreviewImage,
  onToggleStep,
  onOpenCanvas,
  onSaveToDocs,
  onDraftInGmail,
  onCreateCalendarEvent,
  onPinMemory,
  onSendToDevice,
  onExportDocument,
  onMakeSlides,
  previousUserText = '',
  onFeedback,
  onRegenerate,
  onShareMessage,
  onCoPilotAction,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!actionsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActionsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [actionsOpen]);

  const parsedAssistant =
    message.role === 'assistant'
      ? splitNextStepMetadata(message.text)
      : { cleanText: message.text, suggestions: [] };
  const rawDisplayText = parsedAssistant.cleanText;
  const cleanText =
    message.role === 'assistant'
      ? stripDocumentCardMarkers(rawDisplayText)
      : rawDisplayText;
  const cleanMessage =
    message.role === 'assistant' && cleanText !== message.text
      ? { ...message, text: cleanText }
      : message;

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(cleanText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  if (message.role === 'user') {
    return (
      <div className="group flex flex-col items-end gap-1.5">
        {message.images && message.images.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[88%] sm:max-w-[75%]">
            {message.images.map((img) => (
              <button
                key={img.id}
                type="button"
                onClick={() => onPreviewImage(img)}
                className="group relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] dark:focus-visible:ring-[#60A5FA]"
                aria-label={`View attached image: ${img.label}`}
              >
                <img
                  src={img.previewUrl}
                  alt={img.label}
                  className="max-h-56 max-w-[260px] sm:max-w-[300px] w-auto object-cover block"
                />
              </button>
            ))}
          </div>
        )}
        {message.text.trim() && (
          <>
            <div className="max-w-[88%] sm:max-w-[76%] rounded-2xl bg-[#E8EFF8] border border-[#D3DFEE] dark:border-transparent dark:bg-[#1A222D] text-slate-950 dark:text-slate-100 px-4 py-2.5 text-[15px] leading-[1.6] whitespace-pre-wrap break-words select-text">
              {message.text}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy your message"
              className="inline-flex items-center gap-1 min-h-[28px] px-2 rounded-lg text-xs text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </>
        )}
      </div>
    );
  }

  const metaParts: string[] = [];
  if (message.usedWeb) metaParts.push('Web');
  if (message.sources && message.sources.length > 0) {
    metaParts.push(
      `${message.sources.length} ${message.sources.length === 1 ? 'source' : 'sources'}`
    );
  }
  const timeStr = formatShortTime(message.createdAt);
  if (timeStr) metaParts.push(timeStr);

  const hasMoreActions = Boolean(
    onOpenCanvas ||
      onExportDocument ||
      onMakeSlides ||
      onSaveToDocs ||
      onDraftInGmail ||
      onCreateCalendarEvent ||
      onPinMemory ||
      onSendToDevice
  );

  return (
    <div className="flex flex-col items-start gap-2 max-w-full">
      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-display font-semibold text-slate-950 dark:text-slate-100 text-[13px]">
          ONENU
        </span>
        {message.usedWeb && message.sources && message.sources.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
            <Globe className="w-2.5 h-2.5" />
            <span>Live Web</span>
          </span>
        )}
        {isStreaming && streamingStatus && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#0B47A9] dark:text-[#60A5FA]">{streamingStatus}</span>
          </>
        )}
      </div>

      <div className="w-full text-slate-950 dark:text-slate-200">
        {rawDisplayText ? (
          <div className="space-y-4">
            <MarkdownContent
              content={rawDisplayText}
              enableDocumentCards
              previousUserText={previousUserText}
              checkedSteps={message.checkedSteps}
              onToggleStep={
                onToggleStep
                  ? (stepKey, defaultChecked) =>
                      onToggleStep(message.id, stepKey, defaultChecked)
                  : undefined
              }
            />
            {isStreaming && (
              <span
                aria-label="ONENU is writing"
                className="inline-flex items-center gap-1.5 text-[11px] text-[#0F52BA] dark:text-[#60A5FA]"
              >
                <span className="inline-block w-[3px] h-3.5 rounded-full bg-current animate-pulse" />
              </span>
            )}
          </div>
        ) : isStreaming ? (
          <div className="py-1 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:-0.2s]" />
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:-0.1s]" />
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce" />
          </div>
        ) : null}

        {message.images && message.images.length > 0 && (
          <div className={message.text ? 'mt-3 flex flex-wrap gap-3' : 'flex flex-wrap gap-3'}>
            {message.images.map((img) => {
              const ext = img.mimeType === 'image/jpeg' ? 'jpg' : 'png';
              const safeSlug = (img.label || 'onenu-image')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 48);
              return (
                <div
                  key={img.id}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 max-w-full sm:max-w-[440px] shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => onPreviewImage(img)}
                    className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] dark:focus-visible:ring-[#60A5FA]"
                    aria-label={`Preview generated image: ${img.label}`}
                  >
                    <img
                      src={img.previewUrl}
                      alt={img.label}
                      className="w-full max-h-[420px] object-cover block"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-white/95 dark:bg-[#131922]/95 border-t border-slate-200/80 dark:border-slate-800/80">
                    <span className="text-[12px] text-slate-600 dark:text-slate-300 truncate">
                      {img.label}
                    </span>
                    <a
                      href={img.previewUrl}
                      download={`${safeSlug || 'onenu-image'}.${ext}`}
                      className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-lg text-[12px] font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {message.error && (
          <div
            role="alert"
            className="mt-2.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
          >
            <p className="text-[13.5px] text-red-700 dark:text-red-300 leading-relaxed">
              {message.error}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#131922] border border-red-200 dark:border-red-800/80 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/60 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Try again</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Grounded web sources */}
      {message.sources && message.sources.length > 0 && (
        <div className="w-full pt-2 mt-1 border-t border-slate-200 dark:border-slate-800/80">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-400 mb-1.5">
            Sources
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {message.sources.map((source) => (
              <a
                key={source.url}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-2 rounded-lg border border-slate-300/85 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#131922] hover:border-[#0F52BA]/45 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-[#18202B] px-3 py-2 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-slate-950 dark:text-slate-200 truncate group-hover:text-[#0B47A9] dark:group-hover:text-[#60A5FA] transition-colors">
                    {source.title}
                  </div>
                  <div className="text-[11.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5 font-mono">
                    {getHostname(source.url)}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#0B47A9] dark:group-hover:text-[#60A5FA] shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Single Smart Co-Pilot Action Pill */}
      {!isStreaming && cleanText && !message.error && onCoPilotAction && (() => {
        const pill = deriveCoPilotAction(cleanMessage, previousUserText);
        if (!pill) return null;
        return (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => onCoPilotAction(pill, cleanMessage)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0F52BA]/30 dark:border-[#60A5FA]/35 bg-[#0F52BA]/6 dark:bg-[#60A5FA]/10 hover:bg-[#0F52BA]/12 dark:hover:bg-[#60A5FA]/18 px-3 py-1 text-[12px] font-semibold text-[#0B47A9] dark:text-[#93C5FD] transition-colors"
            >
              <span>{pill.label}</span>
            </button>
          </div>
        );
      })()}

      {/* Minimal Message Action Bar */}
      {!isStreaming && message.text && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-0.5 text-slate-600 dark:text-slate-400">
            {onFeedback && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onFeedback(message.id, message.feedback === 'up' ? null : 'up')
                  }
                  title="Good response"
                  aria-label="Thumbs up"
                  className={`inline-flex items-center justify-center h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                    message.feedback === 'up'
                      ? 'text-[#0B47A9] dark:text-[#60A5FA] bg-[#0F52BA]/8 dark:bg-[#60A5FA]/15'
                      : 'hover:text-slate-950 dark:hover:text-slate-200'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onFeedback(message.id, message.feedback === 'down' ? null : 'down')
                  }
                  title="Needs improvement"
                  aria-label="Thumbs down"
                  className={`inline-flex items-center justify-center h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                    message.feedback === 'down'
                      ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40'
                      : 'hover:text-slate-950 dark:hover:text-slate-200'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                title="Regenerate response"
                aria-label="Regenerate"
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-slate-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}

            {onShareMessage && (
              <button
                type="button"
                onClick={() => onShareMessage(cleanMessage)}
                title="Share"
                aria-label="Share"
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-slate-200 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              title={copied ? 'Copied' : 'Copy'}
              aria-label="Copy"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-slate-200 transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>

            {onToggleSpeak && (
              <button
                type="button"
                onClick={() => onToggleSpeak(cleanMessage)}
                title={isSpeaking ? 'Stop reading' : 'Read aloud'}
                aria-label={isSpeaking ? 'Stop reading' : 'Read aloud'}
                className={`inline-flex items-center justify-center h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                  isSpeaking || isLoadingSpeech
                    ? 'text-[#0B47A9] dark:text-[#60A5FA] bg-[#0F52BA]/8 dark:bg-[#60A5FA]/15'
                    : 'hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                {isLoadingSpeech ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isSpeaking ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            {hasMoreActions && (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setActionsOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={actionsOpen}
                  aria-label="More message actions"
                  className={`inline-flex items-center gap-1 min-h-[32px] px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                    actionsOpen
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-slate-100'
                      : 'hover:text-slate-950 dark:hover:text-slate-200'
                  }`}
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>

                {actionsOpen && (
                  <div
                    role="menu"
                    aria-label="Message actions"
                    className="absolute bottom-full left-0 mb-1.5 w-56 rounded-xl border border-slate-300/90 dark:border-slate-800 bg-white dark:bg-[#131922] shadow-xl py-1 z-30"
                  >
                    {onOpenCanvas && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onOpenCanvas(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                        <span>Open in Canvas</span>
                      </button>
                    )}
                    {onMakeSlides && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onMakeSlides(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <Presentation className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                        <span>Turn into Live Canvas</span>
                      </button>
                    )}
                    {onExportDocument && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onExportDocument(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Export (Word / PDF / Excel)</span>
                      </button>
                    )}
                    {onSaveToDocs && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onSaveToDocs(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                        <span>Save to Google Docs</span>
                      </button>
                    )}
                    {onDraftInGmail && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onDraftInGmail(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                        <span>Draft in Gmail</span>
                      </button>
                    )}
                    {onCreateCalendarEvent && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onCreateCalendarEvent(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                        <span>Add Calendar event</span>
                      </button>
                    )}
                    {onPinMemory && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onPinMemory(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <Pin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span>Pin to memory</span>
                      </button>
                    )}
                    {onSendToDevice && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onSendToDevice(cleanMessage);
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2.5 text-left text-[12.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span>Send to other device</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {metaParts.length > 0 && (
            <span className="flex items-center gap-1.5 tabular-nums">
              {metaParts.map((part, idx) => (
                <React.Fragment key={`${part}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{part}</span>
                </React.Fragment>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
