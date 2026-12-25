import React, { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  FileText,
  ImagePlus,
  Monitor,
  MonitorOff,
  Presentation,
  ScanEye,
  X,
} from 'lucide-react';
import type { ChatImage } from '../types/chat';

interface ScreenPanelProps {
  isOpen: boolean;
  onClose: () => void;
  stream: MediaStream | null;
  canShareLive: boolean;
  screenError: string | null;
  autoCapture: boolean;
  onToggleAutoCapture: () => void;
  watchEnabled: boolean;
  watchRule: string;
  watchStatus: 'idle' | 'watching' | 'checking' | 'paused';
  lastWatchAlert: { title: string; summary: string; at: number } | null;
  onChangeWatchRule: (rule: string) => void;
  onToggleWatch: () => void;
  onStartShare: () => void;
  onStopShare: () => void;
  onCaptureNow: () => void;
  onQuickPrompt: (prompt: string) => void;
  onPickUpload: () => void;
  onPickCamera: () => void;
  recentCaptures: ChatImage[];
  onAttachRecent: (img: ChatImage) => void;
  onPreviewImage: (img: ChatImage) => void;
  onSnapToSlides: () => void;
  onSnapToDocument: () => void;
}

const SCREEN_PROMPTS = [
  'Summarize what is on my screen',
  'Explain this page in plain English',
  'Look this up online and verify the facts',
  'Spot any errors or next steps here',
];

const WATCH_PRESETS = [
  'Any error message or red warning appears',
  'A download, upload, or build finishes',
  'A price, metric, or status changes',
];

export function ScreenPanel({
  isOpen,
  onClose,
  stream,
  canShareLive,
  screenError,
  autoCapture,
  onToggleAutoCapture,
  watchEnabled,
  watchRule,
  watchStatus,
  lastWatchAlert,
  onChangeWatchRule,
  onToggleWatch,
  onStartShare,
  onStopShare,
  onCaptureNow,
  onQuickPrompt,
  onPickUpload,
  onPickCamera,
  recentCaptures,
  onAttachRecent,
  onPreviewImage,
  onSnapToSlides,
  onSnapToDocument,
}: ScreenPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isSharing = Boolean(stream);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (stream) {
      video.srcObject = stream;
      video.play().catch(() => {
        // Autoplay may wait briefly for frame readiness
      });
    } else {
      video.srcObject = null;
    }
  }, [stream, isOpen]);

  if (!isOpen) return null;

  const panelBody = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F141B] lg:border-l border-slate-200/95 dark:border-slate-800">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 h-14 px-4 border-b border-slate-200/95 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="font-display text-[15px] font-semibold text-slate-950 dark:text-slate-100 whitespace-nowrap">
            Screen reader
          </h2>
          {isSharing && (
            <span className="text-xs font-medium text-[#0B47A9] dark:text-[#60A5FA] whitespace-nowrap">
              · Sharing
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close screen reader panel"
          className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 scroll-thin pb-safe">
        {/* Live preview stage */}
        <div className="overflow-hidden rounded-2xl border border-slate-300/85 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#0B0F14]">
          {isSharing ? (
            <div className="relative aspect-video bg-black">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="px-5 py-8 flex flex-col items-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-200/90 dark:bg-slate-800/80 flex items-center justify-center text-slate-700 dark:text-slate-300">
                <ScanEye className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-[260px]">
                <p className="text-sm font-medium text-slate-950 dark:text-slate-100">
                  {canShareLive ? 'Share a tab, window, or screen' : 'Show a screenshot or camera photo'}
                </p>
                <p className="text-[13px] text-slate-700 dark:text-slate-400 leading-relaxed">
                  {canShareLive
                    ? 'ONENU reads what is visible on your screen when you send a message.'
                    : 'Mobile browsers restrict live screen sharing from web pages, so upload a screenshot or snap a photo of any screen.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Error notice */}
        {screenError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/90 dark:bg-red-950/40 p-3.5 space-y-2.5 text-[13px] text-red-800 dark:text-red-200 leading-relaxed"
          >
            <p>{screenError}</p>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onPickUpload}
                className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>Upload screenshot</span>
              </button>
              <button
                type="button"
                onClick={onPickCamera}
                className="h-8 px-3 rounded-lg border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-900 dark:text-red-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>Use camera</span>
              </button>
            </div>
          </div>
        )}

        {/* Primary controls */}
        <div className="space-y-2.5">
          {canShareLive && (
            isSharing ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onCaptureNow}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-sm font-medium transition-colors whitespace-nowrap px-3"
                >
                  <ScanEye className="w-4 h-4 shrink-0" />
                  <span>Capture frame</span>
                </button>
                <button
                  type="button"
                  onClick={onStopShare}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap px-3"
                >
                  <MonitorOff className="w-4 h-4 shrink-0" />
                  <span>Stop sharing</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onStartShare}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-sm font-medium transition-colors whitespace-nowrap px-4"
              >
                <Monitor className="w-4 h-4 shrink-0" />
                <span>Share live screen</span>
              </button>
            )
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPickUpload}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-900 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[13.5px] font-medium transition-colors whitespace-nowrap px-3"
            >
              <ImagePlus className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
              <span>Upload image</span>
            </button>
            <button
              type="button"
              onClick={onPickCamera}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-900 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[13.5px] font-medium transition-colors whitespace-nowrap px-3"
            >
              <Camera className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
              <span>Use camera</span>
            </button>
          </div>
        </div>

        {/* Auto-read toggle when sharing live */}
        {isSharing && (
          <div className="flex items-center justify-between gap-3 py-3 border-y border-slate-100 dark:border-slate-800/90">
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100">
                Auto-read on send
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Grab a fresh frame with every message
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoCapture}
              onClick={onToggleAutoCapture}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] dark:focus-visible:ring-[#60A5FA] ${
                autoCapture ? 'bg-[#0F52BA] dark:bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  autoCapture ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        )}

        {/* Proactive Screen Watcher */}
        {isSharing && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131922] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                <p className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                  Notify me when…
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={watchEnabled}
                onClick={onToggleWatch}
                disabled={!watchEnabled && !watchRule.trim()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] ${
                  watchEnabled ? 'bg-[#0F52BA] dark:bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                    watchEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <input
              type="text"
              maxLength={240}
              value={watchRule}
              onChange={(e) => onChangeWatchRule(e.target.value)}
              placeholder="e.g. An error pops up or upload finishes"
              aria-label="Screen watch condition"
              className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] px-3 text-[12.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0F52BA]/60"
            />

            <div className="space-y-1">
              {WATCH_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeWatchRule(preset)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11.5px] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800/80 transition-colors truncate"
                >
                  Use: {preset}
                </button>
              ))}
            </div>

            {watchEnabled && (
              <p className="text-[11.5px] text-[#0F52BA] dark:text-[#93C5FD]">
                {watchStatus === 'checking'
                  ? 'Checking screen change…'
                  : watchStatus === 'paused'
                    ? 'Screen watch paused briefly — will resume automatically.'
                    : 'Monitoring live changes silently (only checks when screen updates).'}
              </p>
            )}

            {lastWatchAlert && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-2.5 space-y-0.5">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  {lastWatchAlert.title || 'Screen alert'}
                </p>
                <p className="text-[12px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  {lastWatchAlert.summary}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Quick prompts while sharing */}
        {isSharing && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Ask about this screen
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/90 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {SCREEN_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onQuickPrompt(prompt)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 text-left text-[13.5px] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Snap & Transform */}
        {(isSharing || recentCaptures.length > 0) && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Snap & Transform
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onSnapToSlides}
                className="min-h-[40px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] hover:border-[#0F52BA]/50 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                <Presentation className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                <span className="truncate">Live Canvas</span>
              </button>
              <button
                type="button"
                onClick={onSnapToDocument}
                className="min-h-[40px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] hover:border-[#0F52BA]/50 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">Word Doc</span>
              </button>
            </div>
          </div>
        )}

        {/* Recent captures */}
        {recentCaptures.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Recent captures
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {recentCaptures.map((img) => (
                <div
                  key={img.id}
                  className="group relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={() => onPreviewImage(img)}
                    className="block w-full aspect-video overflow-hidden"
                    aria-label={`Preview ${img.label}`}
                  >
                    <img
                      src={img.previewUrl}
                      alt={img.label}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 bg-white/95 dark:bg-[#131922] border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {img.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAttachRecent(img)}
                      className="text-[11px] font-medium text-[#0F52BA] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
                    >
                      Attach
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop right side panel */}
      <aside className="hidden lg:block w-[348px] xl:w-[376px] shrink-0 h-full">{panelBody}</aside>

      {/* Mobile bottom sheet */}
      <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
        <button
          type="button"
          aria-label="Dismiss screen reader"
          onClick={onClose}
          className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        />
        <div className="relative z-10 max-h-[85dvh] flex flex-col rounded-t-3xl overflow-hidden bg-white dark:bg-[#0F141B] shadow-2xl">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto my-2.5 shrink-0" />
          <div className="flex-1 overflow-hidden">{panelBody}</div>
        </div>
      </div>
    </>
  );
}
