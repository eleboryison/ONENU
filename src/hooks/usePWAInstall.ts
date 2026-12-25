import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALLED_STORAGE_KEY = 'onenu_pwa_installed';

function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return checkStandaloneMode() || localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
  });
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (checkStandaloneMode()) {
      localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      setIsInstalled(true);
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    // Check browser-reported installed PWAs when supported
    const nav = window.navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<Array<{ platform: string }>>;
    };
    nav.getInstalledRelatedApps?.()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0) {
          localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
          setIsInstalled(true);
        }
      })
      .catch(() => {
        // ignore unsupported environments
      });

    const mql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches || checkStandaloneMode()) {
        localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
        setIsInstalled(true);
      }
    };
    mql.addEventListener?.('change', handleDisplayModeChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // If the browser offers an install prompt, the app is not currently installed
      localStorage.removeItem(INSTALLED_STORAGE_KEY);
      setIsInstalled(checkStandaloneMode());
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mql.removeEventListener?.('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}
