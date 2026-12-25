import type { BrandFontPairing, Workspace, WorkspaceBrandKit } from '../types/chat';

export const DEFAULT_BRAND_KIT: WorkspaceBrandKit = {
  primaryColor: '#0F52BA',
  accentColor: '#0D9488',
  fontPairing: 'Outfit',
  tagline: '',
};

export const BRAND_PRESET_PALETTES: Array<{
  name: string;
  primary: string;
  accent: string;
}> = [
  { name: 'ONENU Cobalt', primary: '#0F52BA', accent: '#0D9488' },
  { name: 'Executive Slate', primary: '#1E293B', accent: '#2563EB' },
  { name: 'Emerald Studio', primary: '#047857', accent: '#D97706' },
  { name: 'Crimson Editorial', primary: '#BE123C', accent: '#0F172A' },
  { name: 'Indigo Horizon', primary: '#4338CA', accent: '#0891B2' },
];

export const VALID_BRAND_FONTS: BrandFontPairing[] = [
  'Outfit',
  'DM Sans',
  'Playfair Display',
  'JetBrains Mono',
];

const LOGO_STORAGE_PREFIX = 'onenu_brand_logo_';

export function isValidHexColor(raw: unknown): raw is string {
  return typeof raw === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.trim());
}

export function sanitizeBrandFont(raw: unknown): BrandFontPairing {
  if (typeof raw === 'string' && VALID_BRAND_FONTS.includes(raw as BrandFontPairing)) {
    return raw as BrandFontPairing;
  }
  return 'Outfit';
}

export function getWorkspaceLogo(workspaceId: string): string | undefined {
  if (typeof window === 'undefined' || !workspaceId) return undefined;
  try {
    const val = localStorage.getItem(`${LOGO_STORAGE_PREFIX}${workspaceId}`);
    return val && val.startsWith('data:image/') ? val : undefined;
  } catch {
    return undefined;
  }
}

export function saveWorkspaceLogo(workspaceId: string, dataUrl?: string): void {
  if (typeof window === 'undefined' || !workspaceId) return;
  try {
    const key = `${LOGO_STORAGE_PREFIX}${workspaceId}`;
    if (dataUrl && dataUrl.startsWith('data:image/')) {
      localStorage.setItem(key, dataUrl);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function compressLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read logo image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid logo image format.'));
      img.onload = () => {
        const maxSide = 192;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || maxSide) * scale));
        const h = Math.max(1, Math.round((img.height || maxSide) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function resolveBrandKit(workspace?: Workspace | null): WorkspaceBrandKit {
  if (!workspace) return { ...DEFAULT_BRAND_KIT };
  return {
    primaryColor: isValidHexColor(workspace.brandPrimary)
      ? workspace.brandPrimary
      : DEFAULT_BRAND_KIT.primaryColor,
    accentColor: isValidHexColor(workspace.brandAccent)
      ? workspace.brandAccent
      : DEFAULT_BRAND_KIT.accentColor,
    fontPairing: sanitizeBrandFont(workspace.brandFont),
    tagline: typeof workspace.brandTagline === 'string' ? workspace.brandTagline.slice(0, 120) : '',
    logoDataUrl: getWorkspaceLogo(workspace.id),
  };
}
