import React, { useMemo } from 'react';
import type { ConversationMoodId } from '../types/chat';

interface CompanionHomeProps {
  headline: string;
  subline: string;
  mood?: ConversationMoodId;
}

const MOOD_AURA: Record<
  ConversationMoodId,
  { auraLight: string; auraDark: string }
> = {
  companion: {
    auraLight:
      'radial-gradient(circle, rgba(15,82,186,0.22) 0%, rgba(13,148,136,0.12) 44%, transparent 72%)',
    auraDark:
      'radial-gradient(circle, rgba(96,165,250,0.18) 0%, rgba(45,212,191,0.09) 42%, transparent 72%)',
  },
  brainstorm: {
    auraLight:
      'radial-gradient(circle, rgba(245,158,11,0.22) 0%, rgba(236,72,153,0.11) 44%, transparent 72%)',
    auraDark:
      'radial-gradient(circle, rgba(251,191,36,0.16) 0%, rgba(244,114,182,0.1) 42%, transparent 72%)',
  },
  focus: {
    auraLight:
      'radial-gradient(circle, rgba(15,82,186,0.24) 0%, rgba(14,165,233,0.12) 44%, transparent 72%)',
    auraDark:
      'radial-gradient(circle, rgba(59,130,246,0.2) 0%, rgba(56,189,248,0.1) 42%, transparent 72%)',
  },
  unwinding: {
    auraLight:
      'radial-gradient(circle, rgba(16,185,129,0.21) 0%, rgba(20,184,166,0.12) 46%, transparent 72%)',
    auraDark:
      'radial-gradient(circle, rgba(52,211,153,0.16) 0%, rgba(45,212,191,0.09) 44%, transparent 72%)',
  },
  mentor: {
    auraLight:
      'radial-gradient(circle, rgba(124,58,237,0.20) 0%, rgba(236,72,153,0.10) 46%, transparent 72%)',
    auraDark:
      'radial-gradient(circle, rgba(167,139,250,0.18) 0%, rgba(244,114,182,0.09) 44%, transparent 72%)',
  },
};

export function CompanionHome({
  headline,
  subline,
  mood = 'companion',
}: CompanionHomeProps) {
  const aura = useMemo(() => MOOD_AURA[mood] ?? MOOD_AURA.companion, [mood]);

  return (
    <div className="relative min-h-full flex flex-col items-center justify-center px-6 sm:px-10 py-10 overflow-hidden select-none">
      {/* Lightweight Static Ambient Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full opacity-80 dark:hidden"
        style={{ background: aura.auraLight }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden dark:block absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full opacity-80"
        style={{ background: aura.auraDark }}
      />

      <div className="relative w-full max-w-xl flex flex-col items-center text-center animate-onenu-rise space-y-2.5">
        <h2
          className="font-display text-[18px] sm:text-[21px] leading-[1.35] font-normal tracking-tight text-slate-950 dark:text-slate-100"
          style={{ textWrap: 'balance' }}
        >
          {headline}
        </h2>
        <p className="text-[13px] sm:text-[13.5px] font-normal text-slate-700 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          {subline}
        </p>
      </div>
    </div>
  );
}
