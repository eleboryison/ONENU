import React from 'react';
import { ArrowRight, ExternalLink, KeyRound, Lock, Sparkles } from 'lucide-react';

interface ByokOnboardingCardProps {
  onOpenApiSettings: () => void;
}

const QUICK_FREE_LINKS = [
  {
    name: 'Google Gemini',
    note: 'Free tier · Web & Vision',
    url: 'https://aistudio.google.com/apikey',
  },
  {
    name: 'GroqCloud',
    note: 'Free tier · Ultra-fast',
    url: 'https://console.groq.com/keys',
  },
  {
    name: 'OpenRouter',
    note: 'Multi-model :free hub',
    url: 'https://openrouter.ai/keys',
  },
];

export function ByokOnboardingCard({ onOpenApiSettings }: ByokOnboardingCardProps) {
  return (
    <div className="flex-1 h-full flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-lg rounded-3xl border border-slate-300/90 dark:border-slate-800 bg-white dark:bg-[#11161E] shadow-[0_12px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.45)] p-6 sm:p-8 space-y-6 onenu-panel-enter">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#0F52BA]/25 dark:border-[#60A5FA]/30 bg-[#0F52BA]/8 dark:bg-[#60A5FA]/10 px-3 py-1 text-xs font-semibold text-[#0B47A9] dark:text-[#93C5FD]">
            <KeyRound className="w-3.5 h-3.5" />
            <span>Welcome to ONENU</span>
          </div>

          <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-950 dark:text-slate-100 leading-tight">
            Connect your own key to begin
          </h1>

          <p className="text-[14.5px] leading-relaxed text-slate-700 dark:text-slate-300">
            ONENU is free and private because you connect your own AI API key. Your key stays
            stored strictly on this device inside your browser and is never saved to a shared
            database.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Grab a free key in under a minute
            </span>
            <span className="inline-flex items-center gap-1 text-[11.5px] text-emerald-700 dark:text-emerald-400 font-medium">
              <Lock className="w-3 h-3" />
              Device-only
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {QUICK_FREE_LINKS.map((item) => (
              <a
                key={item.name}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl border border-slate-300/85 dark:border-slate-800 bg-[#F6F8FC] dark:bg-[#161D27] hover:border-[#0F52BA]/55 dark:hover:border-[#60A5FA]/50 hover:bg-white dark:hover:bg-[#1B2431] px-3 py-2.5 transition-all flex flex-col justify-between gap-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[13px] font-semibold text-slate-950 dark:text-slate-100 group-hover:text-[#0B47A9] dark:group-hover:text-[#93C5FD]">
                    {item.name}
                  </span>
                  <ExternalLink className="w-3 h-3 text-slate-500 group-hover:text-[#0B47A9] dark:group-hover:text-[#93C5FD] shrink-0" />
                </div>
                <span className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-snug">
                  {item.note}
                </span>
              </a>
            ))}
          </div>
        </div>

        <div className="pt-1 space-y-2.5">
          <button
            type="button"
            onClick={onOpenApiSettings}
            className="w-full min-h-[46px] px-5 rounded-xl bg-[#0F52BA] hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <span>Go to API Settings</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-center text-xs text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
            <span>Add two keys (like Gemini + Groq) for automatic failover.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
