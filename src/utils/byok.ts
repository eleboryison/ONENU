const API_KEYS_STORAGE_KEY = 'onenu_user_api_keys';
const ACTIVE_PROVIDER_STORAGE_KEY = 'clearview_provider';

export function getSavedUserApiKeys(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(API_KEYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        clean[k] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getSavedActiveProviderId(): string {
  if (typeof window === 'undefined') return 'gemini';
  try {
    return localStorage.getItem(ACTIVE_PROVIDER_STORAGE_KEY) || 'gemini';
  } catch {
    return 'gemini';
  }
}

export function hasAnySavedApiKey(keys?: Record<string, string>): boolean {
  const map = keys ?? getSavedUserApiKeys();
  return Object.values(map).some((v) => typeof v === 'string' && v.trim().length > 0);
}

export function persistUserApiKeys(keys: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // ignore quota errors
  }
}

export interface ProviderCardMeta {
  id: string;
  label: string;
  badge: string;
  getKeyUrl: string;
  placeholder: string;
  supportsVision: boolean;
  supportsWeb: boolean;
}

export const PRIMARY_BYOK_PROVIDERS: ProviderCardMeta[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    badge: 'Free tier available',
    getKeyUrl: 'https://aistudio.google.com/apikey',
    placeholder: 'AIza...',
    supportsVision: true,
    supportsWeb: true,
  },
  {
    id: 'groq',
    label: 'Groq',
    badge: 'Free tier, ultra-fast',
    getKeyUrl: 'https://console.groq.com/keys',
    placeholder: 'gsk_...',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    badge: 'Multi-model :free hub',
    getKeyUrl: 'https://openrouter.ai/keys',
    placeholder: 'sk-or-...',
    supportsVision: true,
    supportsWeb: false,
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    badge: 'Free tier available',
    getKeyUrl: 'https://console.mistral.ai/api-keys/',
    placeholder: 'Your Mistral key',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    badge: 'Optional',
    getKeyUrl: 'https://platform.openai.com/api-keys',
    placeholder: 'sk-...',
    supportsVision: true,
    supportsWeb: false,
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    badge: 'Optional',
    getKeyUrl: 'https://console.anthropic.com/settings/keys',
    placeholder: 'sk-ant-...',
    supportsVision: true,
    supportsWeb: false,
  },
];

export const PROVIDER_KEY_URLS: Record<string, string> = {
  gemini: 'https://aistudio.google.com/apikey',
  groq: 'https://console.groq.com/keys',
  openrouter: 'https://openrouter.ai/keys',
  nvidia: 'https://build.nvidia.com/explore/discover',
  'nvidia-bolt': 'https://build.nvidia.com/explore/discover',
  mistral: 'https://console.mistral.ai/api-keys/',
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  deepseek: 'https://platform.deepseek.com/api_keys',
  perplexity: 'https://www.perplexity.ai/settings/api',
  together: 'https://api.together.xyz/settings/api-keys',
  xai: 'https://console.x.ai/',
  qwen: 'https://dashscope.console.aliyun.com/apiKey',
};
