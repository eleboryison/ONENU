import type { ConversationMoodId } from '../types/chat';
import type { GeminiVoiceName } from './geminiVoice';

export interface ConversationMoodConfig {
  id: ConversationMoodId;
  label: string;
  shortDesc: string;
  voiceStyle: string;
  defaultVoice: GeminiVoiceName;
  badgeClass: string;
  dotClass: string;
}

export const CONVERSATION_MOODS: ConversationMoodConfig[] = [
  {
    id: 'companion',
    label: 'Companion',
    shortDesc: 'Warm, empathetic, present',
    voiceStyle:
      'Speak warmly, gently, and naturally like a caring, attentive close friend sitting right beside the listener.',
    defaultVoice: 'Kore',
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-200 border-rose-500/25',
    dotClass: 'bg-rose-500',
  },
  {
    id: 'brainstorm',
    label: 'Brainstorm',
    shortDesc: 'Curious, bright, creative',
    voiceStyle:
      'Speak with bright curiosity, lively momentum, and encouraging creative energy.',
    defaultVoice: 'Puck',
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-200 border-amber-500/25',
    dotClass: 'bg-amber-500',
  },
  {
    id: 'focus',
    label: 'Focus',
    shortDesc: 'Calm, crisp, structured',
    voiceStyle:
      'Speak calmly, clearly, and crisply with steady pacing and zero fluff.',
    defaultVoice: 'Kore',
    badgeClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-200 border-indigo-500/25',
    dotClass: 'bg-indigo-500',
  },
  {
    id: 'unwinding',
    label: 'Unwinding',
    shortDesc: 'Soft, slow, soothing',
    voiceStyle:
      'Speak softly, unhurriedly, and soothingly with gentle pauses and a comforting tone.',
    defaultVoice: 'Zephyr',
    badgeClass: 'bg-teal-500/12 text-teal-700 dark:text-teal-200 border-teal-500/25',
    dotClass: 'bg-teal-500',
  },
  {
    id: 'mentor',
    label: 'Mentor',
    shortDesc: 'Grounded, wise, encouraging',
    voiceStyle:
      'Speak with grounded warmth, quiet confidence, and thoughtful clarity like a trusted mentor.',
    defaultVoice: 'Charon',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-200 border-violet-500/25',
    dotClass: 'bg-violet-500',
  },
];

const DEFAULT_MOOD_KEY = 'onenu_default_mood_v1';

export function getMoodConfig(id?: ConversationMoodId | string | null): ConversationMoodConfig {
  const found = CONVERSATION_MOODS.find((m) => m.id === id);
  return found ?? CONVERSATION_MOODS[0];
}

export function loadDefaultMood(): ConversationMoodId {
  try {
    const raw = localStorage.getItem(DEFAULT_MOOD_KEY);
    if (raw && CONVERSATION_MOODS.some((m) => m.id === raw)) {
      return raw as ConversationMoodId;
    }
  } catch {
    // ignore storage errors
  }
  return 'companion';
}

export function saveDefaultMood(mood: ConversationMoodId): void {
  try {
    localStorage.setItem(DEFAULT_MOOD_KEY, mood);
  } catch {
    // ignore storage errors
  }
}
