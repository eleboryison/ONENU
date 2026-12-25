import { getSavedUserApiKeys } from './byok';

export type GeminiVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type VoicePersonaId = 'onenu' | 'otellemi' | 'jerry' | 'ulysses';

export interface VoicePersonaDef {
  id: VoicePersonaId;
  name: string;
  label: string;
  description: string;
  gender: 'female' | 'male';
  geminiVoice: GeminiVoiceName;
  speechStyle: string;
  browserRate: number;
  browserPitch: number;
}

export const VOICE_PERSONAS: VoicePersonaDef[] = [
  {
    id: 'onenu',
    name: 'Onenu',
    label: 'Onenu (Default Female)',
    description:
      'Warm, charming, calm female voice, fluent in English with a natural African accent. Ideal for everyday conversation, storytelling, and guided reading.',
    gender: 'female',
    geminiVoice: 'Kore',
    speechStyle:
      'Warm, charming, calm female voice speaking fluent English with a natural, gentle African accent, smooth cadence, and genuine human warmth.',
    browserRate: 0.96,
    browserPitch: 1.06,
  },
  {
    id: 'otellemi',
    name: 'Otellemi',
    label: 'Otellemi',
    description:
      'Young, witty, warm, and professional voice, fluent in English with a natural African accent. Great for brainstorming, coaching, and lively explanations.',
    gender: 'female',
    geminiVoice: 'Zephyr',
    speechStyle:
      'Young, witty, warm, poised professional voice speaking fluent English with a natural African accent, lively rhythm, and effortless clarity.',
    browserRate: 1.02,
    browserPitch: 1.08,
  },
  {
    id: 'jerry',
    name: 'Jerry',
    label: 'Jerry',
    description:
      'Clear, steady, approachable male voice with balanced pacing. Suited for study sessions, meeting recaps, and technical walk-throughs.',
    gender: 'male',
    geminiVoice: 'Charon',
    speechStyle:
      'Clear, steady, approachable male voice with balanced pacing, crisp diction, and relaxed conversational warmth.',
    browserRate: 0.97,
    browserPitch: 0.9,
  },
  {
    id: 'ulysses',
    name: 'Ulysses',
    label: 'Ulysses',
    description:
      'Deep, composed, authoritative male voice with a smooth cadence. Best for formal presentations, Live Canvas narration, and executive briefings.',
    gender: 'male',
    geminiVoice: 'Fenrir',
    speechStyle:
      'Deep, composed, authoritative male voice with smooth cadence, steady clarity, and thoughtful natural rhythm.',
    browserRate: 0.94,
    browserPitch: 0.82,
  },
];

export const DEFAULT_VOICE_PERSONA: VoicePersonaId = 'onenu';
const PERSONA_STORAGE_KEY = 'onenu_voice_persona_v1';

export function getVoicePersona(id?: VoicePersonaId | string | null): VoicePersonaDef {
  if (id === 'iboro') return VOICE_PERSONAS[0];
  return (
    VOICE_PERSONAS.find((p) => p.id === id) ??
    VOICE_PERSONAS[0]
  );
}

export function getSavedVoicePersonaId(): VoicePersonaId {
  if (typeof window === 'undefined') return DEFAULT_VOICE_PERSONA;
  const raw = localStorage.getItem(PERSONA_STORAGE_KEY);
  if (raw === 'iboro') return 'onenu';
  if (raw && VOICE_PERSONAS.some((p) => p.id === raw)) {
    return raw as VoicePersonaId;
  }
  return DEFAULT_VOICE_PERSONA;
}

export function saveVoicePersonaId(id: VoicePersonaId): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PERSONA_STORAGE_KEY, id);
    const def = getVoicePersona(id);
    localStorage.setItem(AUDIO_STORAGE_KEY, def.geminiVoice);
  } catch {
    // ignore storage errors
  }
}

export const GEMINI_VOICES: Array<{
  id: GeminiVoiceName;
  label: string;
  vibe: string;
}> = [
  { id: 'Kore', label: 'Onenu', vibe: 'Warm African English · Female' },
  { id: 'Zephyr', label: 'Otellemi', vibe: 'Witty African English · Young Pro' },
  { id: 'Charon', label: 'Jerry', vibe: 'Clear & steady · Male' },
  { id: 'Fenrir', label: 'Ulysses', vibe: 'Deep & composed · Male' },
  { id: 'Puck', label: 'Bright', vibe: 'Lively & upbeat' },
];

export const DEFAULT_GEMINI_VOICE: GeminiVoiceName = 'Kore';

const AUDIO_STORAGE_KEY = 'onenu_gemini_voice';

export function getSavedGeminiVoice(): GeminiVoiceName {
  if (typeof window === 'undefined') return DEFAULT_GEMINI_VOICE;
  const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
  if (raw && GEMINI_VOICES.some((v) => v.id === raw)) {
    return raw as GeminiVoiceName;
  }
  return getVoicePersona(getSavedVoicePersonaId()).geminiVoice;
}

export function saveGeminiVoice(voice: GeminiVoiceName): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, voice);
  } catch {
    // ignore storage quota errors
  }
}

export function getVoicePersonaForGeminiVoice(
  voice?: GeminiVoiceName | string | null,
  fallbackId?: VoicePersonaId | null
): VoicePersonaDef {
  if (fallbackId && fallbackId !== 'onenu') {
    const explicit = VOICE_PERSONAS.find((p) => p.id === fallbackId);
    if (explicit && (!voice || explicit.geminiVoice === voice)) return explicit;
  }
  if (voice) {
    const byVoice = VOICE_PERSONAS.find((p) => p.geminiVoice === voice);
    if (byVoice) return byVoice;
  }
  return getVoicePersona(fallbackId || getSavedVoicePersonaId());
}

export function stripMarkdownForSpeech(text: string): string {
  let out = text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/\[\[ONENU_DOC:[^\]]*\]\]/gi, ' ')
    .replace(/\[\[\/ONENU_DOC\]\]/gi, ' ')
    .replace(/\[\[ONENU_DOC[\s\S]*$/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ');

  // Normalize LaTeX blocks & inline maths into natural spoken English
  out = out
    .replace(/\\(?:begin|end)\{[^}]*\}/g, ' ')
    .replace(/\\\[|\\\]|\\\(|\\\)|\$\$/g, ' ')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\\\\/g, ', ')
    .replace(/\s+&\s+/g, ' ');

  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 over $2 ');
  }

  out = out
    .replace(/\\sqrt(?:\[[^\]]*\])?\{([^{}]*)\}/g, ' square root of $1 ')
    .replace(/\\(?:text|mathrm|mathbf|mathit|mathsf|operatorname)\{([^{}]*)\}/g, ' $1 ')
    .replace(/\^\\circ|\\degree|\^°/g, ' degrees')
    .replace(/\^2\b/g, ' squared')
    .replace(/\^3\b/g, ' cubed')
    .replace(/\\times|\\cdot/g, ' times ')
    .replace(/\\div/g, ' divided by ')
    .replace(/\\pm/g, ' plus or minus ')
    .replace(/\\approx/g, ' approximately ')
    .replace(/\\neq/g, ' not equal to ')
    .replace(/\\leq/g, ' less than or equal to ')
    .replace(/\\geq/g, ' greater than or equal to ')
    .replace(/\\infty/g, ' infinity ')
    .replace(/\\pi\b/g, ' pi ')
    .replace(/\\theta\b/g, ' theta ')
    .replace(/\\alpha\b/g, ' alpha ')
    .replace(/\\beta\b/g, ' beta ')
    .replace(/\\gamma\b/g, ' gamma ')
    .replace(/\\delta\b/gi, ' delta ')
    .replace(/\\lambda\b/g, ' lambda ')
    .replace(/\\mu\b/g, ' mu ')
    .replace(/\\sigma\b/g, ' sigma ')
    .replace(/\\omega\b/g, ' omega ')
    .replace(/\\(?:rightarrow|to)\b/g, ' goes to ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/\\[,;! ]/g, ' ')
    .replace(/[{}^]/g, ' ');

  // Clean Markdown syntax while preserving natural pauses
  return out
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/gm, ' ')
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*•+]\s+(?:\[[ xX]\]\s*)?/gm, '')
    .replace(/\[[ xX]\]/g, ' ')
    .replace(/\|/g, ', ')
    .replace(/[*_~]/g, '')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface CachedClip {
  audioBase64: string;
  mimeType: string;
}

const audioCache = new Map<string, CachedClip>();
const MAX_CACHE_ITEMS = 28;

let sharedAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeSessionId = 0;
let activeSpeechTimers: number[] = [];
let activeSpeechKeepAlive: number | null = null;
let cachedBrowserVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

function refreshBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    if (!voicesListenerAttached && typeof window.speechSynthesis.addEventListener === 'function') {
      voicesListenerAttached = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        try {
          cachedBrowserVoices = window.speechSynthesis.getVoices();
        } catch {
          // ignore
        }
      });
    }
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) cachedBrowserVoices = list;
    return cachedBrowserVoices;
  } catch {
    return cachedBrowserVoices;
  }
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshBrowserVoices();
}

function clearBrowserSpeechTimers(): void {
  if (activeSpeechKeepAlive !== null && typeof window !== 'undefined') {
    window.clearInterval(activeSpeechKeepAlive);
    activeSpeechKeepAlive = null;
  }
  if (typeof window !== 'undefined' && activeSpeechTimers.length > 0) {
    for (const id of activeSpeechTimers) {
      window.clearTimeout(id);
    }
  }
  activeSpeechTimers = [];
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext || w.webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function unlockGeminiAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // ignore resume error
      });
    }
    if (ctx) {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    }
  } catch {
    // ignore Web Audio unlock errors
  }

  // Synchronously prime window.speechSynthesis inside user gesture so Chrome/Safari
  // allow fallback speech after async streaming/fetch completes.
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      refreshBrowserVoices();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
        const primer = new SpeechSynthesisUtterance('');
        primer.volume = 0;
        primer.rate = 1;
        window.speechSynthesis.speak(primer);
      }
    } catch {
      // ignore speechSynthesis prime errors
    }
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hasAudioContainerHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // RIFF (WAV), OggS, ID3, fLaC, MP3 frame sync, M4A/ftyp, EBML/WebM
  const b0 = bytes[0];
  const b1 = bytes[1];
  const b2 = bytes[2];
  const b3 = bytes[3];
  if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) return true; // RIFF
  if (b0 === 0x4f && b1 === 0x67 && b2 === 0x67 && b3 === 0x53) return true; // OggS
  if (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) return true; // ID3
  if (b0 === 0x66 && b1 === 0x4c && b2 === 0x61 && b3 === 0x43) return true; // fLaC
  if (b0 === 0xff && (b1 & 0xe0) === 0xe0) return true; // MPEG/ADTS sync
  if (b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3) return true; // WebM/EBML
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return true; // MP4/M4A ftyp
  }
  return false;
}

function wrapPcmAsWav(pcmBytes: Uint8Array, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Uint8Array {
  const dataSize = pcmBytes.byteLength;
  const wav = new Uint8Array(44 + dataSize);
  const view = new DataView(wav.buffer);
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) wav[offset + i] = str.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  wav.set(pcmBytes, 44);
  return wav;
}

function ensurePlayableAudioBytes(
  bytes: Uint8Array,
  mimeType: string
): { bytes: Uint8Array; mimeType: string } {
  const lower = (mimeType || '').toLowerCase();
  const isRawPcmHint = lower.includes('l16') || lower.includes('pcm');
  if (isRawPcmHint || !hasAudioContainerHeader(bytes)) {
    const rateMatch = /rate=(\d+)/i.exec(mimeType);
    const rate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]) || 24000)) : 24000;
    return {
      bytes: wrapPcmAsWav(bytes, rate, 1, 16),
      mimeType: 'audio/wav',
    };
  }
  return { bytes, mimeType: mimeType || 'audio/wav' };
}

export function stopGeminiSpeech(): void {
  activeSessionId += 1;
  clearBrowserSpeechTimers();
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeSourceNode) {
    try {
      activeSourceNode.onended = null;
      activeSourceNode.stop();
      activeSourceNode.disconnect();
    } catch {
      // ignore teardown errors
    }
    activeSourceNode = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.onplay = null;
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore teardown errors
    }
    activeAudioEl = null;
  }
  if (activeBlobUrl) {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // ignore revoke errors
    }
    activeBlobUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function pickBrowserVoice(persona: VoicePersonaDef): SpeechSynthesisVoice | null {
  const voices = refreshBrowserVoices();
  if (!voices.length) return null;
  if (persona.gender === 'female') {
    return (
      voices.find((v) => /en[-_](NG|ZA|KE|GH)/i.test(v.lang)) ??
      voices.find(
        (v) =>
          /en[-_](GB|US|NG|AU)/i.test(v.lang) &&
          /female|libby|sonia|samantha|aria|jenny|zira|karen|victoria|google uk english female/i.test(
            v.name
          )
      ) ??
      voices.find((v) => /en[-_]GB/i.test(v.lang)) ??
      voices.find((v) => v.lang.startsWith('en')) ??
      voices[0]
    );
  }
  return (
    voices.find(
      (v) =>
        /en[-_](GB|US|NG|ZA|AU)/i.test(v.lang) &&
        /male|ryan|guy|daniel|david|mark|george|thomas|google uk english male/i.test(v.name)
    ) ??
    voices.find((v) => /en[-_]GB/i.test(v.lang)) ??
    voices.find((v) => v.lang.startsWith('en')) ??
    voices[0]
  );
}

function splitTextIntoSpeechChunks(text: string, maxLen = 190): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  const pushPiece = (piece: string) => {
    const trimmed = piece.trim();
    if (!trimmed) return;
    if (trimmed.length <= maxLen) {
      if (current && current.length + 1 + trimmed.length <= maxLen) {
        current = `${current} ${trimmed}`;
      } else {
        if (current) chunks.push(current);
        current = trimmed;
      }
      return;
    }
    // Split oversized sentences on commas/semicolons/colons, then words
    const subParts = trimmed.split(/(?<=[,;:])\s+/);
    for (const sub of subParts) {
      if (sub.length <= maxLen) {
        if (current && current.length + 1 + sub.length <= maxLen) {
          current = `${current} ${sub}`;
        } else {
          if (current) chunks.push(current);
          current = sub;
        }
      } else {
        const words = sub.split(/\s+/);
        for (const w of words) {
          if (!w) continue;
          if (current && current.length + 1 + w.length <= maxLen) {
            current = `${current} ${w}`;
          } else {
            if (current) chunks.push(current);
            current = w;
          }
        }
      }
    }
  };

  for (const s of sentences) {
    pushPiece(s);
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [clean.slice(0, maxLen)];
}

function speakWithBrowserFallback(
  text: string,
  persona: VoicePersonaDef,
  sessionId: number,
  opts: PlayGeminiSpeechOptions
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const chunks = splitTextIntoSpeechChunks(text, 190);
  if (!chunks.length) {
    if (sessionId === activeSessionId) opts.onEnd?.();
    return true;
  }

  try {
    clearBrowserSpeechTimers();
    const synth = window.speechSynthesis;
    const needsCancelDelay = synth.speaking || synth.pending;
    if (needsCancelDelay) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }

    let started = false;
    let ended = false;
    let chunkIndex = 0;

    const finish = () => {
      if (ended) return;
      ended = true;
      clearBrowserSpeechTimers();
      if (sessionId === activeSessionId) {
        opts.onEnd?.();
      }
    };

    const startKeepAlive = () => {
      if (activeSpeechKeepAlive !== null) return;
      activeSpeechKeepAlive = window.setInterval(() => {
        if (sessionId !== activeSessionId || ended) {
          clearBrowserSpeechTimers();
          return;
        }
        try {
          if (synth.paused) synth.resume();
        } catch {
          // ignore
        }
      }, 2500);
    };

    const speakNext = () => {
      if (sessionId !== activeSessionId || ended) return;
      if (chunkIndex >= chunks.length) {
        finish();
        return;
      }

      const chunkText = chunks[chunkIndex];
      const utt = new SpeechSynthesisUtterance(chunkText);
      const chosen = pickBrowserVoice(persona);
      if (chosen) utt.voice = chosen;
      utt.lang = chosen?.lang || 'en-GB';
      utt.rate = persona.browserRate;
      utt.pitch = persona.browserPitch;

      utt.onstart = () => {
        if (sessionId !== activeSessionId || ended) return;
        if (!started) {
          started = true;
          startKeepAlive();
          opts.onStart?.();
        }
      };

      utt.onend = () => {
        if (sessionId !== activeSessionId || ended) return;
        chunkIndex += 1;
        if (chunkIndex < chunks.length) {
          const t = window.setTimeout(speakNext, 15);
          activeSpeechTimers.push(t);
        } else {
          finish();
        }
      };

      utt.onerror = () => {
        if (sessionId !== activeSessionId || ended) return;
        chunkIndex += 1;
        if (chunkIndex < chunks.length && started) {
          const t = window.setTimeout(speakNext, 15);
          activeSpeechTimers.push(t);
        } else {
          finish();
        }
      };

      if (synth.paused) synth.resume();
      synth.speak(utt);

      // Watchdog on first chunk so browsers that silently drop speechSynthesis never hang UI
      if (chunkIndex === 0) {
        const watchdog = window.setTimeout(() => {
          if (sessionId !== activeSessionId || ended || started) return;
          if (synth.speaking || synth.pending) {
            started = true;
            startKeepAlive();
            opts.onStart?.();
            return;
          }
          finish();
        }, 2200);
        activeSpeechTimers.push(watchdog);
      }
    };

    if (needsCancelDelay) {
      const delayId = window.setTimeout(speakNext, 60);
      activeSpeechTimers.push(delayId);
    } else {
      speakNext();
    }
    return true;
  } catch {
    clearBrowserSpeechTimers();
    return false;
  }
}

export interface PlayGeminiSpeechOptions {
  text: string;
  voice?: GeminiVoiceName;
  personaId?: VoicePersonaId;
  style?: string;
  onLoading?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

function getCacheKey(voice: string, style: string, text: string): string {
  return `${voice}|${style.slice(0, 60)}|${text.slice(0, 2400)}`;
}

function rememberClip(key: string, clip: CachedClip): void {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  }
  audioCache.set(key, clip);
  if (audioCache.size > MAX_CACHE_ITEMS) {
    const oldest = audioCache.keys().next().value;
    if (oldest) audioCache.delete(oldest);
  }
}

export async function prefetchGeminiSpeech(
  text: string,
  voice?: GeminiVoiceName,
  style?: string
): Promise<void> {
  const cleaned = stripMarkdownForSpeech(text).slice(0, 2400);
  if (!cleaned) return;
  const userApiKeys = getSavedUserApiKeys();
  if (!userApiKeys.gemini) return;
  const persona = getVoicePersonaForGeminiVoice(voice, getSavedVoicePersonaId());
  const resolvedVoice = voice || persona.geminiVoice;
  const resolvedStyle = style || persona.speechStyle;
  const key = getCacheKey(resolvedVoice, resolvedStyle, cleaned);
  if (audioCache.has(key)) return;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleaned,
        voice: resolvedVoice,
        style: resolvedStyle,
        userApiKeys,
      }),
    });
    if (!res.ok) return;
    const json = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (json.audioBase64) {
      rememberClip(key, {
        audioBase64: json.audioBase64,
        mimeType: json.mimeType || 'audio/wav',
      });
    }
  } catch {
    // quiet prefetch failure
  }
}

export async function playGeminiSpeech(opts: PlayGeminiSpeechOptions): Promise<void> {
  const cleaned = stripMarkdownForSpeech(opts.text).slice(0, 2400);
  if (!cleaned) {
    opts.onEnd?.();
    return;
  }

  stopGeminiSpeech();
  const sessionId = activeSessionId;
  const persona = getVoicePersonaForGeminiVoice(opts.voice, opts.personaId);
  const voice = opts.voice || persona.geminiVoice;
  const style = opts.style || persona.speechStyle;
  const userApiKeys = getSavedUserApiKeys();

  // If the user has not saved a Gemini key (e.g. Groq/OpenRouter-only BYOK),
  // fall back gracefully to browser speech tuned to their selected persona.
  if (!userApiKeys.gemini) {
    const ok = speakWithBrowserFallback(cleaned, persona, sessionId, opts);
    if (!ok) {
      opts.onError?.('Add a Gemini key in Settings for neural voices, or try another browser.');
    }
    return;
  }

  const cacheKey = getCacheKey(voice, style, cleaned);
  let clip = audioCache.get(cacheKey);
  if (!clip) {
    opts.onLoading?.();
    const controller = new AbortController();
    activeAbortController = controller;
    const timeoutId =
      typeof window !== 'undefined'
        ? window.setTimeout(() => controller.abort(), 14000)
        : null;

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleaned, voice, style, userApiKeys }),
        signal: controller.signal,
      });
      if (sessionId !== activeSessionId) return;

      const json = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !json.audioBase64) {
        throw new Error(json?.error || 'Could not play voice right now.');
      }
      clip = {
        audioBase64: json.audioBase64,
        mimeType: json.mimeType || 'audio/wav',
      };
      rememberClip(cacheKey, clip);
    } catch {
      if (sessionId !== activeSessionId) return;
      // Seamless browser speech fallback if Gemini TTS hits quota, timeout, or error
      const ok = speakWithBrowserFallback(cleaned, persona, sessionId, opts);
      if (!ok) {
        opts.onError?.('Could not play voice right now.');
      }
      return;
    } finally {
      if (timeoutId !== null && typeof window !== 'undefined') {
        window.clearTimeout(timeoutId);
      }
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  }

  if (sessionId !== activeSessionId || !clip) return;

  const rawBytes = base64ToUint8Array(clip.audioBase64);
  const playable = ensurePlayableAudioBytes(rawBytes, clip.mimeType);

  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if ((ctx.state as string) !== 'running') {
        throw new Error('AudioContext remained suspended');
      }
      const copyBuf = playable.bytes.buffer.slice(
        playable.bytes.byteOffset,
        playable.bytes.byteOffset + playable.bytes.byteLength
      ) as ArrayBuffer;
      const audioBuffer = await ctx.decodeAudioData(copyBuf);
      if (sessionId !== activeSessionId) return;
      if ((ctx.state as string) !== 'running') {
        throw new Error('AudioContext suspended before playback');
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      activeSourceNode = source;

      source.onended = () => {
        if (activeSourceNode === source) activeSourceNode = null;
        if (sessionId === activeSessionId) opts.onEnd?.();
      };

      opts.onStart?.();
      source.start(0);
      return;
    } catch {
      if (sessionId !== activeSessionId) return;
    }
  }

  let blobUrl = '';
  let audio: HTMLAudioElement | null = null;
  try {
    const blob = new Blob([playable.bytes.buffer as ArrayBuffer], {
      type: playable.mimeType || 'audio/wav',
    });
    blobUrl = URL.createObjectURL(blob);
    activeBlobUrl = blobUrl;

    audio = new Audio(blobUrl);
    audio.preload = 'auto';
    activeAudioEl = audio;

    let startedSignaled = false;
    audio.onplay = () => {
      if (sessionId === activeSessionId && !startedSignaled) {
        startedSignaled = true;
        opts.onStart?.();
      }
    };
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (activeBlobUrl === blobUrl) {
        URL.revokeObjectURL(blobUrl);
        activeBlobUrl = null;
      }
      if (sessionId === activeSessionId) opts.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (activeBlobUrl === blobUrl) {
        URL.revokeObjectURL(blobUrl);
        activeBlobUrl = null;
      }
      if (sessionId === activeSessionId) {
        const ok = speakWithBrowserFallback(cleaned, persona, sessionId, opts);
        if (!ok) {
          opts.onError?.('Could not play voice right now.');
        }
      }
    };

    await audio.play();
    if (sessionId === activeSessionId && !startedSignaled) {
      startedSignaled = true;
      opts.onStart?.();
    }
  } catch {
    if (activeAudioEl === audio) activeAudioEl = null;
    if (blobUrl && activeBlobUrl === blobUrl) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
      activeBlobUrl = null;
    }
    if (sessionId === activeSessionId) {
      const ok = speakWithBrowserFallback(cleaned, persona, sessionId, opts);
      if (!ok) {
        opts.onError?.('Tap Read aloud again to allow audio playback in your browser.');
      }
    }
  }
}

export async function transcribeAudioBlob(blob: Blob): Promise<string> {
  const userApiKeys = getSavedUserApiKeys();
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const audioBase64 = window.btoa(binary);
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || 'audio/webm',
      userApiKeys,
    }),
  });
  const json = (await res.json()) as { transcript?: string; error?: string };
  if (!res.ok) {
    throw new Error(json?.error || 'Could not transcribe voice note.');
  }
  return typeof json.transcript === 'string' ? json.transcript.trim() : '';
}
