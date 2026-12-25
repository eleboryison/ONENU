import type {
  ChatThread,
  ConversationMoodId,
  PinnedMemory,
  ReminderItem,
  Workspace,
  WorkspaceTask,
} from '../types/chat';

export interface NewChatPrompt {
  headline: string;
  subline: string;
  focusSubject?: string;
}

interface BuildNewChatPromptInput {
  userFirstName?: string | null;
  userEmail?: string | null;
  activeMood: ConversationMoodId;
  memories: PinnedMemory[];
  reminders: ReminderItem[];
  workspaces: Workspace[];
  workspaceTasks?: WorkspaceTask[];
  activeWorkspaceId: string;
  threads: ChatThread[];
  customInstructions?: string;
  seed: number;
}

type DayPeriod = 'early_morning' | 'morning' | 'afternoon' | 'evening' | 'night';

function getDayPeriod(hour: number): DayPeriod {
  if (hour >= 5 && hour < 9) return 'early_morning';
  if (hour >= 9 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

function getTimeSalutation(hour: number): 'Good morning' | 'Good afternoon' | 'Good evening' {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function resolveIntimateName(
  userFirstName?: string | null,
  userEmail?: string | null,
  seed = 0
): { formal: string; casual: string } {
  const emailLower = (userEmail || '').trim().toLowerCase();
  const cleanFirst = (userFirstName || '').trim();
  if (/^endurance$/i.test(cleanFirst) || emailLower === 'eleboryison@gmail.com') {
    const formal = seed % 4 === 3 ? 'Endurance' : 'Mr. Endurance';
    return { formal, casual: 'Endurance' };
  }
  if (cleanFirst) {
    return { formal: cleanFirst, casual: cleanFirst };
  }
  return { formal: '', casual: '' };
}

function cleanSnippet(raw: string, maxLen = 58): string {
  const normalized = raw.replace(/\s+/g, ' ').replace(/[.?!]+$/, '').trim();
  if (normalized.length <= maxLen) return normalized;
  const sliced = normalized.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.trim()}`;
}

interface DomainRule {
  pattern: RegExp;
  label: string;
}

const SUBSTANCE_DOMAINS: DomainRule[] = [
  {
    pattern: /\b(slide|slides|deck|presentation|keynote|prezi|pitch\s+deck)\b/i,
    label: 'your presentation deck',
  },
  {
    pattern: /\b(canvas|draft|essay|article|proposal|memorandum|memo|letter|report|manuscript)\b/i,
    label: 'the piece you were drafting',
  },
  {
    pattern: /\b(curriculum|syllabus|lesson\s+plan|cambridge|igcse|exam|students|teaching|lecture|courseware)\b/i,
    label: 'your teaching and curriculum work',
  },
  {
    pattern: /\b(research|paper|dissertation|thesis|literature\s+review|dossier|citation|methodology)\b/i,
    label: 'your research work',
  },
  {
    pattern: /\b(monte\s+carlo|dixon|poisson|regression|probability|odds|quantitative|statistical|forecast|model|portfolio|trading)\b/i,
    label: 'your quantitative analysis',
  },
  {
    pattern: /\b(sidebar|react|typescript|component|app|interface|endpoint|firestore|database|bug|deploy|code|ui|ux|feature|streaming)\b/i,
    label: 'your software build',
  },
  {
    pattern: /\b(email|gmail|inbox|calendar|meeting|agenda|client|schedule|roadmap|strategy|launch|business)\b/i,
    label: 'your strategy and schedule',
  },
  {
    pattern: /\b(cv|resume|interview|career|github|profile|biography|bio)\b/i,
    label: 'your profile and career materials',
  },
];

/**
 * Distills the high-level substance/theme of a conversation without copying raw user messages.
 */
function distillThreadSubstance(thread: ChatThread): string | null {
  const messages = Array.isArray(thread.messages) ? thread.messages : [];
  if (messages.length === 0) return null;

  const sampleText = [
    thread.title || '',
    ...messages.slice(0, 3).map((m) => m.text || ''),
    ...messages.slice(-2).map((m) => m.text || ''),
  ]
    .join(' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .slice(0, 2200);

  if (!sampleText.trim()) return null;

  let bestLabel: string | null = null;
  let bestScore = 0;

  for (const rule of SUBSTANCE_DOMAINS) {
    const matches = sampleText.match(new RegExp(rule.pattern.source, 'gi'));
    if (matches && matches.length > bestScore) {
      bestScore = matches.length;
      bestLabel = rule.label;
    }
  }

  return bestLabel;
}

function distillMemorySubstance(raw: string): { label: string; isAction: boolean } | null {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/^(?:the\s+)?user\s+(?:is|works\s+on|wants\s+to|needs\s+to|focuses\s+on)\s+/i, '')
    .replace(/^(?:preference|goal|project|role|focus|priority|deadline):\s*/i, '')
    .replace(/^(?:i\s+am|i'm|working\s+on|building|creating|developing)\s+/i, '')
    .replace(/[.?!]+$/, '')
    .trim();

  if (cleaned.length < 4) return null;

  for (const rule of SUBSTANCE_DOMAINS) {
    if (rule.pattern.test(cleaned)) {
      return { label: rule.label, isAction: true };
    }
  }

  // Keep only short, clean noun phrases; avoid raw sentence dumps
  const words = cleaned.split(/\s+/);
  if (words.length <= 6) {
    return {
      label: cleanSnippet(cleaned, 48).toLowerCase(),
      isAction: /\b(?:project|plan|launch|study|work|app|build|goal|write|design|research)\b/i.test(
        cleaned
      ),
    };
  }

  return null;
}

function buildIntimateOpenings(
  formalName: string,
  casualName: string,
  hour: number,
  dayOfWeek: number
): NewChatPrompt[] {
  const salutation = getTimeSalutation(hour);
  const period = getDayPeriod(hour);
  const addr = formalName ? `, ${formalName}` : '';
  const cAddr = casualName ? `, ${casualName}` : '';

  const pool: NewChatPrompt[] = [
    {
      headline: `${salutation}${addr}. What should we talk about today?`,
      subline: 'Share whatever is on your heart or mind, and I will gladly think through it with you.',
    },
    {
      headline: `${salutation}${addr}. It is always good to have you here. Where would you like to begin?`,
      subline: 'We can explore an idea quietly, solve a challenge together, or simply talk.',
    },
    {
      headline: `${salutation}${addr}. What has been on your mind lately?`,
      subline: 'Speak freely, even if it is just an early thought. We can shape it gently together.',
    },
    {
      headline: `${salutation}${cAddr}. I am right here with you. What feels worth exploring today?`,
      subline: 'A thoughtful question, a careful plan, or an unhurried conversation, I am listening.',
    },
    {
      headline: `${salutation}${addr}. Would you like a calm space to plan, or a sharp partner to build with?`,
      subline: 'Tell me what matters most to you right now, and we will take it one thoughtful step at a time.',
    },
    {
      headline: `${salutation}${addr}. What are we bringing to life together today?`,
      subline: 'Bring a blank page, a difficult decision, or anything close to your work today.',
    },
  ];

  if (period === 'early_morning') {
    pool.push(
      {
        headline: `An early start${addr}. What should we talk about this quiet morning?`,
        subline: 'Early hours are wonderful for clarity before the rest of the day asks for your attention.',
      },
      {
        headline: `A fresh morning to you${addr}. What deserves your best energy first today?`,
        subline: 'Tell me what lies ahead of you, and I will help make your morning lighter.',
      }
    );
  } else if (period === 'morning') {
    pool.push(
      {
        headline: `I hope your morning is treating you kindly${addr}. What should we look at first?`,
        subline: 'Whenever you are ready, we can move seamlessly from ideas to writing or strategy.',
      },
      {
        headline: `Good morning${addr}. Anything meaningful waiting for your focus today?`,
        subline: 'Take your time. We can map out a plan together or simply talk things through.',
      }
    );
  } else if (period === 'afternoon') {
    pool.push(
      {
        headline: `Good afternoon${addr}. How has your day been unfolding so far?`,
        subline: 'Whether you need gentle momentum on a task or a fresh pair of eyes, I am glad to help.',
      },
      {
        headline: `Warm afternoon greeting${addr}. What would feel most helpful to focus on right now?`,
        subline: 'Bring a challenge, an early draft, or simply whatever is sitting quietly in your thoughts.',
      }
    );
  } else if (period === 'evening') {
    pool.push(
      {
        headline: `Good evening${addr}. How did today treat you?`,
        subline: 'Take a breath, reflect on what went well today, or calmly prepare one step for tomorrow.',
      },
      {
        headline: `Wishing you a peaceful evening${cAddr}. Are you winding down, or still thinking through an idea?`,
        subline: 'There is no rush at all. Tell me whatever is on your mind tonight.',
      }
    );
  } else {
    pool.push(
      {
        headline: `Quiet night hours${addr}. What keeps your thoughts moving tonight?`,
        subline: 'For late thoughts, sudden inspiration, or simply talking things out, I am right here with you.',
      },
      {
        headline: `Still awake and reflecting${addr}? What should we talk about tonight?`,
        subline: 'Capture a quiet idea before resting, or clear your head so tomorrow feels effortless.',
      }
    );
  }

  // Day-of-week personal variations (0 = Sunday .. 6 = Saturday)
  switch (dayOfWeek) {
    case 0:
      pool.push(
        {
          headline: `Wishing you a peaceful Sunday${addr}. What is on your mind before the new week arrives?`,
          subline: 'We can reflect gently, organize Monday with calm, or talk about anything you enjoy.',
        },
        {
          headline: `Happy Sunday${cAddr}. Looking quietly toward Monday, or enjoying a slower pace today?`,
          subline: 'Either way, I am right here whenever you wish to talk or plan lightly.',
        }
      );
      break;
    case 1:
      pool.push(
        {
          headline: `Happy Monday${addr}. How would you like to set the pace for your week?`,
          subline: 'Let us choose one meaningful priority together, or start with a conversation.',
        },
        {
          headline: `A fresh week ahead${addr}. What should we talk about this Monday?`,
          subline: 'Begin with your most important goal or whatever first caught your attention today.',
        }
      );
      break;
    case 2:
      pool.push(
        {
          headline: `Warm Tuesday greeting${addr}. What are we building or thinking through together today?`,
          subline: 'Steady, unhurried progress goes far. Tell me where you feel like starting.',
        },
        {
          headline: `Happy Tuesday${cAddr}. What feels most worth your care and focus right now?`,
          subline: 'Share a question, a spark of an idea, or something you wish to carry forward.',
        }
      );
      break;
    case 3:
      pool.push(
        {
          headline: `Wishing you a steady Wednesday${addr}. What should we talk about today?`,
          subline: 'Midweek is a lovely moment to pause, refine what matters, and keep moving with ease.',
        },
        {
          headline: `Happy Wednesday${cAddr}. How are things shaping up for you this week?`,
          subline: 'Ask freely, test an idea aloud, or let us solve something side by side.',
        }
      );
      break;
    case 4:
      pool.push(
        {
          headline: `Good Thursday to you${addr}. Is there anything you would love to move forward today?`,
          subline: 'We can finish something important together or explore a completely fresh thought.',
        },
        {
          headline: `Happy Thursday${cAddr}. What is calling for your thoughtful attention today?`,
          subline: 'Clear answers, careful writing, or quiet perspective, whatever serves you best.',
        }
      );
      break;
    case 5:
      pool.push(
        {
          headline: `Happy Friday${addr}. Bringing this week to a close, or dreaming up something new?`,
          subline: 'Tie up an open thread with ease, or talk openly about where you want to go next.',
        },
        {
          headline: `Warm Friday wishes${cAddr}. How is the close of your week feeling so far?`,
          subline: 'Notice what you accomplished this week, or plan gently for what comes next.',
        }
      );
      break;
    case 6:
      pool.push(
        {
          headline: `Easy Saturday${addr}. What would you genuinely enjoy talking about today?`,
          subline: 'No pressure at all. Curious questions, personal passions, or calm thinking.',
        },
        {
          headline: `Happy Saturday${cAddr}. Resting well today, or tinkering quietly on an idea?`,
          subline: 'I am always glad to share an unhurried chat or deep creative focus with you.',
        }
      );
      break;
  }

  return pool;
}

export function buildNewChatPrompt({
  userFirstName,
  userEmail,
  memories,
  reminders,
  workspaces,
  workspaceTasks = [],
  activeWorkspaceId,
  threads,
  seed,
}: BuildNewChatPromptInput): NewChatPrompt {
  const now = new Date();
  const hour = now.getHours();
  const dayOfWeek = now.getDay();
  const salutation = getTimeSalutation(hour);
  const { formal, casual } = resolveIntimateName(userFirstName, userEmail, seed);
  const namedAddr = formal ? `, ${formal}` : '';

  const intimatePool = buildIntimateOpenings(formal, casual, hour, dayOfWeek);
  const contextualPool: NewChatPrompt[] = [];

  // 1. Open project checklist tasks (concise substance, never verbatim conversation dumps)
  const scopedTasks = workspaceTasks
    .filter(
      (t) =>
        !t.done &&
        t.title.trim().length > 2 &&
        (activeWorkspaceId === 'all' || t.workspaceId === activeWorkspaceId)
    )
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  for (const task of scopedTasks.slice(0, 2)) {
    const taskTitle = cleanSnippet(task.title, 52);
    const wsObj = workspaces.find((w) => w.id === task.workspaceId);
    const wsName = wsObj?.name ? cleanSnippet(wsObj.name, 30) : '';
    contextualPool.push({
      headline: wsName
        ? `${salutation}${namedAddr}. Would you like to focus on ${taskTitle} for ${wsName} today?`
        : `${salutation}${namedAddr}. Should we focus on ${taskTitle} today, or talk about something else?`,
      subline: 'I noticed this on your project list, and we can start there or take a fresh direction.',
      focusSubject: wsName ? `${taskTitle} (${wsName})` : taskTitle,
    });
  }

  // 2. Open reminders
  const openReminders = reminders
    .filter((r) => r.status !== 'done' && r.title.trim().length > 2)
    .sort((a, b) => a.dueAtMs - b.dueAtMs);

  for (const rem of openReminders.slice(0, 2)) {
    const task = cleanSnippet(rem.title, 52);
    contextualPool.push({
      headline: `${salutation}${namedAddr}. Would you like to revisit ${task} today, or begin with something new?`,
      subline: 'Just let me know whether that feels important right now or if your mind is elsewhere.',
      focusSubject: task,
    });
  }

  // 3. Active workspace theme
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;
  if (activeWs?.name.trim()) {
    const wsName = cleanSnippet(activeWs.name, 36);
    contextualPool.push({
      headline: `${salutation}${namedAddr}. Are we dedicating this conversation to ${wsName}?`,
      subline: 'Tell me what outcome you are hoping for here, or feel free to change course anytime.',
      focusSubject: wsName,
    });
  }

  // 4. Distilled substance of recent learned memories & past themes (NEVER copying raw chat text)
  const scopedMemories = memories.filter(
    (m) =>
      m.fact.trim().length > 4 &&
      (activeWorkspaceId === 'all' ||
        m.workspaceId === 'all' ||
        m.workspaceId === activeWorkspaceId)
  );

  for (const mem of scopedMemories.slice(0, 3)) {
    const distilled = distillMemorySubstance(mem.fact);
    if (!distilled) continue;
    contextualPool.push({
      headline: `${salutation}${namedAddr}. Would you like to spend time on ${distilled.label} today, or talk about something new?`,
      subline: 'I keep what matters to you close in mind, and it is always your call where we focus.',
      focusSubject: distilled.label,
    });
  }

  const seenThemes = new Set<string>();
  for (const thread of threads) {
    if (
      activeWorkspaceId !== 'all' &&
      activeWorkspaceId !== 'general' &&
      thread.workspaceId !== activeWorkspaceId
    ) {
      continue;
    }
    const theme = distillThreadSubstance(thread);
    if (!theme || seenThemes.has(theme)) continue;
    seenThemes.add(theme);

    contextualPool.push({
      headline: `${salutation}${namedAddr}. Would you like to continue ${theme}, or talk about something new today?`,
      subline: 'We can pick up that work with fresh energy or begin on a completely clean slate.',
      focusSubject: theme,
    });
    if (seenThemes.size >= 2) break;
  }

  // Mostly serve intimate, fresh day-aware openings (~70%), weaving in distilled substance (~30%)
  const showContextual = contextualPool.length > 0 && Math.abs(seed) % 3 === 2;
  if (showContextual) {
    return contextualPool[Math.abs(Math.floor(seed / 3)) % contextualPool.length];
  }

  return intimatePool[Math.abs(seed) % intimatePool.length];
}
