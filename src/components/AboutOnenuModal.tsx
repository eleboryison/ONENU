import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ExternalLink, Info, MessageSquare, Phone, X } from 'lucide-react';
import { auth } from '../firebase';
import { OnenuLogo } from './OnenuLogo';
import { DEFAULT_CREATOR_PROFILE, type CreatorLiveSummary } from '../types/creator';

interface AboutOnenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  onAskAboutCreator: (prompt: string) => void;
}

export function AboutOnenuModal({
  isOpen,
  onClose,
  onBack,
  onAskAboutCreator,
}: AboutOnenuModalProps) {
  const [summary, setSummary] = useState<CreatorLiveSummary | null>(null);
  const [contactBubbleOpen, setContactBubbleOpen] = useState(false);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setContactBubbleOpen(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contactBubbleOpen) {
          setContactBubbleOpen(false);
        } else {
          onClose();
        }
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (bubbleRef.current && !bubbleRef.current.contains(e.target as Node)) {
        setContactBubbleOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen, contactBubbleOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const load = async () => {
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/creator-summary', { headers });
        if (!res.ok) return;
        const json = (await res.json()) as { creator?: CreatorLiveSummary };
        if (!cancelled && json.creator) {
          setSummary(json.creator);
        }
      } catch {
        // use curated fallback quietly
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const githubHandle = summary?.githubUsername || DEFAULT_CREATOR_PROFILE.githubUsername;
  const githubUrl = summary?.githubUrl || `https://github.com/${githubHandle}`;
  const uppercaseName = 'ENDURANCE PETER NYIAM';
  const shortLocation = (summary?.location || 'Abuja, Nigeria')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();
  const customWebsite =
    summary?.websiteUrl &&
    summary.websiteUrl.trim() &&
    !summary.websiteUrl.toLowerCase().includes(`github.com/${githubHandle.toLowerCase()}`)
      ? summary.websiteUrl.trim()
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-onenu-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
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
            <OnenuLogo size={26} />
            <h2
              id="about-onenu-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              About ONENU
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About ONENU"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scroll-thin p-5 sm:p-6 space-y-6 pb-safe">
          {/* Elevated Primary Statement */}
          <section className="space-y-3">
            <p className="font-display text-[17px] sm:text-[18px] leading-[1.55] font-normal text-slate-950 dark:text-slate-100 [text-wrap:balance]">
              <span className="text-[#0B47A9] dark:text-[#60A5FA]">ONENU</span>: Your intelligent command centre for live reasoning, real-time visual screen
              guidance, deep research, image creation, instant documents, and Live Canvas.
            </p>
          </section>

          {/* Creator Identity with Info Bubble Button */}
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800/90 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="text-[14px] font-normal text-slate-900 dark:text-slate-100 leading-relaxed space-y-0.5">
                <p>Created by:</p>
                <p className="font-bold tracking-wide">MR {uppercaseName}</p>
                <p>A Distinguished Educator,</p>
                <p>Software Developer &amp; Systems Architect</p>
                <p className="text-slate-700 dark:text-slate-300">- {shortLocation}</p>
              </div>

              {/* Contact Info Popover Trigger */}
              <div className="relative shrink-0" ref={bubbleRef}>
                <button
                  type="button"
                  onClick={() => setContactBubbleOpen((prev) => !prev)}
                  aria-expanded={contactBubbleOpen}
                  aria-label="View contact info"
                  title="Contact info"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:bg-[#0F52BA]/10 hover:text-[#0F52BA] dark:hover:bg-[#60A5FA]/15 dark:hover:text-[#93C5FD] transition-colors"
                >
                  <Info className="w-4 h-4" />
                </button>

                {/* Popover Bubble */}
                {contactBubbleOpen && (
                  <div className="absolute right-0 top-11 z-20 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141B25] p-4 shadow-xl space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <span className="text-xs font-normal text-slate-900 dark:text-slate-100">
                        Direct Contact
                      </span>
                      <button
                        type="button"
                        onClick={() => setContactBubbleOpen(false)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-xs"
                      >
                        Close
                      </button>
                    </div>

                    <div className="space-y-2.5 text-[13px]">
                      <div>
                        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          Email Address
                        </span>
                        <a
                          href="mailto:eleboryison@gmail.com"
                          className="font-normal text-[#0F52BA] dark:text-[#93C5FD] hover:underline truncate block"
                        >
                          eleboryison@gmail.com
                        </a>
                      </div>

                      <div>
                        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          Contact Number
                        </span>
                        <a
                          href="tel:+2348131212896"
                          className="inline-flex items-center gap-1.5 font-normal text-slate-800 dark:text-slate-200 hover:text-[#0F52BA] dark:hover:text-[#93C5FD]"
                        >
                          <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>+234 813 121 2896</span>
                        </a>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Clean Typographic Links */}
            <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-700 dark:text-slate-400">
              <a
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-normal text-[#0B47A9] dark:text-[#93C5FD] hover:underline"
              >
                <span>Profile</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              {customWebsite && (
                <a
                  href={customWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-normal text-slate-700 dark:text-slate-300 hover:text-[#0F52BA] dark:hover:text-[#93C5FD] hover:underline"
                >
                  <span>Website</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </section>

          {/* Action */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAskAboutCreator('Who built ONENU and what are his main projects and roles?');
              }}
              className="min-h-[40px] px-4 inline-flex items-center gap-2 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Ask ONENU about ENDURANCE PETER</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
