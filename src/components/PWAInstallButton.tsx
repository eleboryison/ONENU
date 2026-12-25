import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'settings';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  // In the sidebar, only show when directly installable or on iOS to stay uncluttered
  if (variant === 'sidebar' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'settings' ? (
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[40px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isInstallable ? 'Install ONENU' : 'How to install'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[40px] px-3 flex items-center gap-2 rounded-xl border border-[#0F52BA]/25 bg-[#0F52BA]/7 hover:bg-[#0F52BA]/12 text-[#0F52BA] dark:border-[#60A5FA]/30 dark:bg-[#60A5FA]/12 dark:hover:bg-[#60A5FA]/18 dark:text-[#93C5FD] text-[13.5px] font-medium transition-colors whitespace-nowrap"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{isInstallable ? 'Install app' : 'Install on iPhone'}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="pwa-guide-title"
                className="font-display text-[16px] font-semibold text-slate-900 dark:text-slate-100"
              >
                {isIOS ? 'Install on iPhone or iPad' : 'Install ONENU on your phone'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[36px] min-w-[36px] -mr-1.5 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-[14px] text-slate-700 dark:text-slate-300 list-decimal pl-5 leading-relaxed">
                <li>Open ONENU in <strong>Safari</strong>.</li>
                <li>Tap the <strong>Share</strong> button in the toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-[14px] text-slate-700 dark:text-slate-300 list-decimal pl-5 leading-relaxed">
                <li>Open the hosted ONENU link in <strong>Chrome</strong> on your Android phone.</li>
                <li>Tap the three-dot menu (<strong>⋮</strong>) in the top right corner.</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[40px] rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-sm font-medium transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
