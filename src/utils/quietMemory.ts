export interface QuietMemoryProfile {
  enabled: boolean;
  displayName?: string;
  toneSignals: string[];
  goals: string[];
  interests: string[];
  backgroundNotes: string[];
  turnsObserved: number;
  updatedAt: number;
}

const STORAGE_KEY = 'onenu_quiet_memory_v1';

const DEFAULT_PROFILE: QuietMemoryProfile = {
  enabled: true,
  toneSignals: [],
  goals: [],
  interests: [],
  backgroundNotes: [],
  turnsObserved: 0,
  updatedAt: 0,
};

function dedupePush(list: string[], value: string, maxItems = 8): string[] {
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, 140);
  if (!cleaned || cleaned.length < 4) return list;
  const low = cleaned.toLowerCase();
  const filtered = list.filter((item) => item.toLowerCase() !== low);
  return [...filtered, cleaned].slice(-maxItems);
}

export function loadQuietMemory(): QuietMemoryProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<QuietMemoryProfile>;
    return {
      enabled: parsed.enabled !== false,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName.slice(0, 60) : undefined,
      toneSignals: Array.isArray(parsed.toneSignals)
        ? parsed.toneSignals.filter((s): s is string => typeof s === 'string').slice(-8)
        : [],
      goals: Array.isArray(parsed.goals)
        ? parsed.goals.filter((s): s is string => typeof s === 'string').slice(-8)
        : [],
      interests: Array.isArray(parsed.interests)
        ? parsed.interests.filter((s): s is string => typeof s === 'string').slice(-8)
        : [],
      backgroundNotes: Array.isArray(parsed.backgroundNotes)
        ? parsed.backgroundNotes.filter((s): s is string => typeof s === 'string').slice(-8)
        : [],
      turnsObserved: typeof parsed.turnsObserved === 'number' ? parsed.turnsObserved : 0,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveQuietMemory(profile: QuietMemoryProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function setQuietMemoryEnabled(enabled: boolean): QuietMemoryProfile {
  const current = loadQuietMemory();
  const next: QuietMemoryProfile = { ...current, enabled, updatedAt: Date.now() };
  saveQuietMemory(next);
  return next;
}

export function clearQuietMemory(): QuietMemoryProfile {
  const current = loadQuietMemory();
  const next: QuietMemoryProfile = {
    ...DEFAULT_PROFILE,
    enabled: current.enabled,
    updatedAt: Date.now(),
  };
  saveQuietMemory(next);
  return next;
}

/**
 * Quietly distills lightweight tone, goals, and background details strictly
 * inside the user's browser. Never stores full chat logs or quotes old messages.
 */
export function updateQuietMemoryFromMessage(userText: string): QuietMemoryProfile {
  const current = loadQuietMemory();
  if (!current.enabled) return current;
  const text = userText.replace(/\s+/g, ' ').trim();
  if (text.length < 10) return current;

  let { displayName, toneSignals, goals, interests, backgroundNotes } = current;

  // Name cue
  const nameMatch = /\b(?:my name is|call me|i'm called|i am called)\s+([A-Z][a-zA-Z'-]{1,24})\b/i.exec(text);
  if (nameMatch?.[1]) {
    const candidate = nameMatch[1].trim();
    if (!/^(here|tired|ready|fine|good|sorry|just|busy|sure|happy|new)$/i.test(candidate)) {
      displayName = candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  // Communication style preferences
  if (/\b(keep it short|be brief|concise|tl;?dr|straight to the point|no fluff)\b/i.test(text)) {
    toneSignals = dedupePush(toneSignals, 'Prefers crisp, direct answers without fluff');
  }
  if (/\b(step[- ]by[- ]step|explain simply|like i'm|simple terms|easy language|beginner)\b/i.test(text)) {
    toneSignals = dedupePush(toneSignals, 'Appreciates clear, plain-English explanations');
  }
  if (/\b(formal|executive|british english|professional tone|board[- ]ready)\b/i.test(text)) {
    toneSignals = dedupePush(toneSignals, 'Often needs composed, executive-ready phrasing');
  }
  if (/\b(funny|witty|casual|joke|chill|relaxed)\b/i.test(text)) {
    toneSignals = dedupePush(toneSignals, 'Enjoys warm, witty, relaxed conversation');
  }

  // Recurring goals
  const goalMatch =
    /\b(?:i(?:'m| am) (?:trying to|working on|building|preparing for|studying for|planning to|launching)|my goal is to)\s+([^.?!;\n]{6,95})/i.exec(
      text
    );
  if (goalMatch?.[1]) {
    goals = dedupePush(goals, `Working on: ${goalMatch[1].trim()}`);
  }

  // Personal background / role cues (non-sensitive summary only)
  const roleMatch =
    /\b(?:i work as|i'm a|i am a|i teach|i run|i lead|i live in|based in)\s+([^.?!;\n]{4,80})/i.exec(
      text
    );
  if (
    roleMatch?.[1] &&
    !/\b(bit|little|lot|fan|big|not|just|really|very|feeling|sure|sorry)\b/i.test(
      roleMatch[1].split(' ')[0] || ''
    )
  ) {
    backgroundNotes = dedupePush(backgroundNotes, roleMatch[0].trim());
  }

  // Domain interest signals
  const interestPairs: Array<[RegExp, string]> = [
    [/\b(trading|forex|stocks?|crypto|quant|portfolio|markets?)\b/i, 'Finance & trading'],
    [/\b(lesson note|curriculum|cambridge|students?|teaching|school|exam|quiz|math)\b/i, 'Education & teaching'],
    [/\b(react|typescript|python|code|api|app|software|design|ui|ux|website)\b/i, 'Software & product building'],
    [/\b(proposal|board|pitch|slide|presentation|report|meeting|startup|business)\b/i, 'Strategy & leadership'],
    [/\b(football|soccer|basketball|analytics|stats|match|league)\b/i, 'Sports & analytics'],
    [/\b(write|book|essay|story|blog|letter|article)\b/i, 'Writing & communication'],
  ];
  for (const [rx, label] of interestPairs) {
    if (rx.test(text)) {
      interests = dedupePush(interests, label, 6);
    }
  }

  const next: QuietMemoryProfile = {
    enabled: current.enabled,
    displayName,
    toneSignals,
    goals,
    interests,
    backgroundNotes,
    turnsObserved: current.turnsObserved + 1,
    updatedAt: Date.now(),
  };
  saveQuietMemory(next);
  return next;
}

/**
 * Formats a compact, natural background context string for system instructions.
 * Returns empty string if disabled or nothing useful has been observed yet.
 */
export function buildQuietMemoryContext(profile?: QuietMemoryProfile): string {
  const p = profile ?? loadQuietMemory();
  if (!p.enabled) return '';
  const lines: string[] = [];
  if (p.displayName) lines.push(`Preferred name: ${p.displayName}`);
  if (p.toneSignals.length) lines.push(`Communication style: ${p.toneSignals.join('; ')}`);
  if (p.goals.length) lines.push(`Current goals: ${p.goals.join('; ')}`);
  if (p.interests.length) lines.push(`Recurring interests: ${p.interests.join(', ')}`);
  if (p.backgroundNotes.length) lines.push(`Background context: ${p.backgroundNotes.join('; ')}`);
  if (lines.length === 0) return '';
  return [
    'Quiet background profile (for warmth, tone, and understanding ONLY; DO NOT paste old chats or say "I remember from our previous chat" unless the user brings it up first):',
    ...lines.map((l) => `- ${l}`),
  ].join('\n');
}
