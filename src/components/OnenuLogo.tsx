import React from 'react';
import logoImg from '../assets/images/onenu_logo_pure_aperture.jpg';

interface OnenuLogoProps {
  size?: number;
  glow?: boolean;
  className?: string;
}

export function OnenuLogo({ size = 30, glow = false, className = '' }: OnenuLogoProps) {
  return (
    <img
      src={logoImg}
      alt="ONENU logo"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-[24%] object-cover shadow-sm ring-1 ring-slate-900/12 dark:ring-white/18 select-none transition-transform duration-300 ${
        glow ? 'shadow-md shadow-[#0F52BA]/20 dark:shadow-[#38BDF8]/15' : ''
      } ${className}`}
      draggable={false}
    />
  );
}

interface OnenuWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function OnenuWordmark({ size = 'md', className = '' }: OnenuWordmarkProps) {
  const sizeClass =
    size === 'lg'
      ? 'text-[34px] tracking-[0.09em] pl-[0.09em]'
      : size === 'sm'
        ? 'text-[18px] tracking-[0.07em]'
        : 'text-[21px] tracking-[0.08em]';

  return (
    <span
      className={`font-display font-extrabold leading-none whitespace-nowrap shrink-0 select-none bg-gradient-to-r from-[#090F1C] via-[#0F3C91] to-[#0369A1] dark:from-white dark:via-[#E2F2FF] dark:to-[#38BDF8] bg-clip-text text-transparent ${sizeClass} ${className}`}
    >
      ONENU
    </span>
  );
}
