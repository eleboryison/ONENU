import type { ChatMessage } from '../types/chat';

export interface CoPilotPillAction {
  kind:
    | 'live-canvas'
    | 'doc-studio'
    | 'meeting-notes'
    | 'voice-settings'
    | 'web-search';
  label: string;
  query?: string;
}

export interface NextStepCard {
  title: string;
  prompt: string;
}

export interface ParsedAssistantText {
  cleanText: string;
  suggestions: NextStepCard[];
}

const NEXT_STEP_TAG_COMPLETE_RX = /<!--\s*ONENU_NEXT:\s*(\[[\s\S]*?\])\s*-->/i;
const NEXT_STEP_TAG_ANY_RX = /<!--\s*ONENU_NEXT:[\s\S]*?(?:-->|$)/gi;
const NEXT_STEP_PARTIAL_OPEN_RX = /(?:\r?\n)?<!--\s*(?:O(?:N(?:E(?:N(?:U(?:_(?:N(?:E(?:X(?:T(?::[\s\S]*)?)?)?)?)?)?)?)?)?)?)?$/;

const GREETING_RX =
  /^(?:hey|hi|hello|yo|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|what'?s\s+up|thanks?|thank\s+you|okay|ok|cool|nice|great|got\s+it|bye|see\s+you|no\s+problem|you'?re\s+welcome|glad\s+to\s+help|happy\s+to\s+help|sounds\s+good)\b/i;

const GENERIC_TITLE_RX =
  /^(?:explore\s+(?:another|a\s+different|more)\s+angle|learn\s+more|ask\s+(?:a\s+)?follow[- ]?up|tell\s+me\s+more|go\s+deeper|find\s+out\s+more|read\s+more|more\s+(?:details|info|information)|continue|next\s+steps?|follow[- ]?up|dig\s+deeper|explain\s+more|explain\s+with\s+an?\s+example|see\s+an?\s+example|another\s+perspective|keep\s+going|what'?s\s+next)\.?$/i;

const TOPIC_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'about',
  'your',
  'mine',
  'what',
  'when',
  'where',
  'which',
  'while',
  'would',
  'could',
  'should',
  'please',
  'help',
  'make',
  'give',
  'show',
  'tell',
  'explain',
  'write',
  'create',
  'draft',
  'build',
  'need',
  'want',
  'like',
  'just',
  'also',
  'some',
  'more',
  'than',
  'then',
  'them',
  'they',
  'there',
  'here',
  'been',
  'being',
  'have',
  'does',
  'will',
  'can',
  'you',
  'how',
  'why',
  'who',
  'overview',
  'summary',
  'introduction',
  'conclusion',
  'notes',
  'details',
  'background',
  'example',
  'examples',
  'steps',
  'key',
  'takeaways',
  'answer',
  'response',
]);

function isCasualOrBrief(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;
  const words = clean.split(/\s+/).filter(Boolean).length;
  const nonEmptyLines = clean.split(/\n+/).filter((l) => l.trim().length > 0).length;
  if (words < 34) return true;
  if (nonEmptyLines === 1 && words < 45) return true;
  if (words < 55 && GREETING_RX.test(clean)) return true;
  return false;
}

function isValidSpecificSuggestion(item: unknown): item is NextStepCard {
  if (!item || typeof item !== 'object') return false;
  const record = item as { title?: unknown; prompt?: unknown };
  if (typeof record.title !== 'string' || typeof record.prompt !== 'string') return false;
  const title = record.title.replace(/\s+/g, ' ').trim();
  const prompt = record.prompt.replace(/\s+/g, ' ').trim();
  if (title.length < 6 || title.length > 68) return false;
  if (prompt.length < 10 || prompt.length > 260) return false;
  if (GENERIC_TITLE_RX.test(title)) return false;
  return true;
}

/**
 * Strips the invisible ONENU_NEXT metadata tag from assistant replies (including
 * incomplete chunks while streaming) and extracts up to 2 validated context-aware
 * suggestion cards.
 */
export function splitNextStepMetadata(rawText: string): ParsedAssistantText {
  if (!rawText) return { cleanText: '', suggestions: [] };

  let suggestions: NextStepCard[] = [];
  const match = rawText.match(NEXT_STEP_TAG_COMPLETE_RX);
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1]) as unknown;
      if (Array.isArray(parsed)) {
        const seen = new Set<string>();
        for (const item of parsed) {
          if (!isValidSpecificSuggestion(item)) continue;
          const title = item.title.replace(/\s+/g, ' ').trim();
          const prompt = item.prompt.replace(/\s+/g, ' ').trim();
          const key = title.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          suggestions.push({ title, prompt });
          if (suggestions.length >= 2) break;
        }
      }
    } catch {
      suggestions = [];
    }
  }

  const cleanText = rawText
    .replace(NEXT_STEP_TAG_ANY_RX, '')
    .replace(NEXT_STEP_PARTIAL_OPEN_RX, '')
    .trimEnd();

  return { cleanText, suggestions };
}

function cleanTopicPhrase(raw: string): string {
  const cleaned = raw
    .replace(/[*_`~#"“”‘’]/g, '')
    .replace(/^\d+[.)]\s*/, '')
    .replace(/^(?:about|on|for|regarding|understanding|exploring|the|a|an|how to|guide to|overview of)\s+/i, '')
    .replace(/[?.!,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const words = cleaned.split(' ').slice(0, 5);
  const candidate = words.join(' ').trim();
  if (candidate.length < 3 || candidate.length > 42) return '';
  if (words.every((w) => TOPIC_STOP_WORDS.has(w.toLowerCase()))) return '';
  return candidate;
}

/**
 * Extracts a short, concrete topic phrase grounded directly in the current
 * assistant reply or the user's question so fallback cards never sound generic.
 */
function extractFocusTopic(text: string, previousUserText: string): string {
  // 1. Prefer a specific markdown heading in the assistant's reply
  const headingMatches = [...text.matchAll(/^#{1,3}\s+([^\n#]{3,60})$/gm)];
  for (const m of headingMatches) {
    const candidate = cleanTopicPhrase(m[1]);
    if (
      candidate &&
      !/^(?:executive summary|introduction|conclusion|key points|next steps|summary|overview|body|closing|references|sources)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  // 2. Quoted subject / title in user prompt or reply
  const quoted = `${previousUserText} ${text}`.match(/["“]([^"”]{3,42})["”]/);
  if (quoted?.[1]) {
    const candidate = cleanTopicPhrase(quoted[1]);
    if (candidate) return candidate;
  }

  // 3. Subject line if an email/memo was drafted
  const subjectMatch = text.match(/^(?:subject|re|topic):\s*([^\n]{3,48})$/im);
  if (subjectMatch?.[1]) {
    const candidate = cleanTopicPhrase(subjectMatch[1]);
    if (candidate) return candidate;
  }

  // 4. Meaningful phrase from the user's question
  const userCleaned = previousUserText
    .replace(
      /^(?:please\s+)?(?:can|could|would)\s+you\s+(?:please\s+)?/i,
      ''
    )
    .replace(
      /^(?:explain|describe|define|compare|write|draft|create|solve|calculate|help me(?:\s+with|\s+understand)?|tell me(?:\s+about)?|what\s+(?:is|are|was|were|does)|how\s+(?:do|does|did|to|can))\s+/i,
      ''
    )
    .replace(/[?.!,;:]+$/g, '')
    .trim();
  const userCandidate = cleanTopicPhrase(userCleaned);
  if (userCandidate) {
    const userWords = userCandidate.split(' ');
    if (userWords.length >= 1 && !/^(?:it|this|that|me|us)$/i.test(userCandidate)) {
      return userCandidate;
    }
  }

  // 5. Bolded key term in the first 350 chars of the reply
  const boldMatch = text.slice(0, 350).match(/\*\*([^*]{3,36})\*\*/);
  if (boldMatch?.[1]) {
    const candidate = cleanTopicPhrase(boldMatch[1]);
    if (candidate) return candidate;
  }

  return '';
}

/**
 * Returns at most ONE subtle Co-Pilot action pill when it genuinely saves
 * the user a step. Returns null on casual Q&A or short conversational turns.
 */
export function deriveCoPilotAction(
  message: ChatMessage,
  previousUserText = ''
): CoPilotPillAction | null {
  if (message.role !== 'assistant' || message.error || !message.text) return null;
  const text = message.text.trim();
  const userLow = previousUserText.toLowerCase();
  const textLow = text.toLowerCase();
  const words = text.split(/\s+/).length;

  // Never clutter brief casual replies
  if (
    words < 26 &&
    !/\b(voice|accent|speaker|meeting|slide|presentation|live canvas|doc studio|letter|proposal|lesson note)\b/i.test(
      userLow
    )
  ) {
    return null;
  }

  // Explicit voice / accent setup help
  if (
    /\b(voice settings|change (?:your|my|the) voice|onenu voice|otellemi|african accent|read aloud)\b/i.test(
      `${userLow} ${textLow}`
    )
  ) {
    return { kind: 'voice-settings', label: 'Open Voice Settings →' };
  }

  // Live Web Search helpful when reply expresses uncertainty about fresh info
  if (
    !message.usedWeb &&
    /\b(i (?:don't|do not) have (?:access to )?(?:real[- ]time|live|current|up[- ]to[- ]date)|as of my last|cannot browse|latest (?:price|news|score|weather|update))\b/i.test(
      textLow
    ) &&
    previousUserText.trim().length > 4
  ) {
    return {
      kind: 'web-search',
      label: 'Run Live Web Search',
      query: previousUserText.trim(),
    };
  }

  // Meeting Notes
  if (
    /\b(meeting notes?|transcript|action items?|minutes of the meeting|lecture notes?)\b/i.test(
      `${userLow} ${textLow}`
    ) &&
    words >= 35
  ) {
    return { kind: 'meeting-notes', label: 'Open Meeting Notes →' };
  }

  // Live Canvas / visual deck
  if (
    /\b(slide|deck|presentation|pitch|live canvas|prezi|visual walkthrough)\b/i.test(userLow) ||
    (text.includes('onenu-visual') && words >= 35)
  ) {
    return { kind: 'live-canvas', label: 'Launch Live Canvas →' };
  }
  if (words >= 140 && (/^##\s+/m.test(text) || /\n\s*1\.\s+/.test(text))) {
    if (/\b(diagram|timeline|roadmap|process|overview|strategy|stages?|phases?|framework)\b/i.test(textLow)) {
      return { kind: 'live-canvas', label: 'Visualize in Live Canvas →' };
    }
  }

  // Doc Studio for structured long-form deliverables
  if (
    words >= 90 &&
    /\b(formal letter|proposal|lesson note|invoice|report|memo|handout|policy|contract|business plan|essay|minutes)\b/i.test(
      `${userLow} ${textLow}`
    )
  ) {
    return { kind: 'doc-studio', label: 'Open Doc Studio →' };
  }

  return null;
}

/**
 * Generates strictly 2 concrete, conversation-grounded next-step suggestion cards
 * for substantial or open-ended replies. Prefers validated model-generated cards
 * directly grounded in this turn; otherwise builds topic-specific fallbacks and
 * returns [] rather than showing vague or generic fillers.
 */
export function deriveNextStepCards(
  message: ChatMessage,
  previousUserText = '',
  modelSuggestions: NextStepCard[] = []
): NextStepCard[] {
  if (message.role !== 'assistant' || message.error || !message.text) return [];
  if (isCasualOrBrief(message.text)) return [];

  if (modelSuggestions.length > 0) {
    return modelSuggestions.slice(0, 2);
  }

  const text = message.text;
  const low = text.toLowerCase();
  const userLow = previousUserText.toLowerCase();
  const combined = `${userLow} ${low}`;
  const topic = extractFocusTopic(text, previousUserText);
  const shortTopic = topic && topic.length <= 28 ? topic : '';

  // Specific document formats first (directly actionable for the drafted document)
  if (/\bproposal\b/i.test(combined)) {
    return [
      {
        title: 'Tighten the executive summary',
        prompt: 'Tighten the executive summary of this proposal so it leads with the core value and outcome.',
      },
      {
        title: 'Draft the cover email to send it',
        prompt: 'Draft a short, polished cover email to send with this proposal.',
      },
    ];
  }

  if (/\blesson note\b/i.test(combined)) {
    return [
      {
        title: shortTopic ? `Write exit questions on ${shortTopic}` : 'Write 5 exit-ticket questions',
        prompt: shortTopic
          ? `Write 5 quick exit-ticket questions based on this lesson note about ${shortTopic}.`
          : 'Write 5 quick exit-ticket questions that match these lesson objectives.',
      },
      {
        title: 'Add a hands-on class activity',
        prompt: 'Add a practical 10-minute group or pair activity for this lesson note.',
      },
    ];
  }

  if (/\b(?:formal letter|cover letter|application letter|complaint letter)\b/i.test(combined)) {
    return [
      {
        title: 'Sharpen the opening paragraph',
        prompt: 'Sharpen the opening paragraph of this letter so it states the purpose clearly and confidently.',
      },
      {
        title: 'Proofread tone and formatting',
        prompt: 'Review this letter for formal tone, salutation, sign-off accuracy, and tighten any wordy lines.',
      },
    ];
  }

  if (/\b(?:memo|memorandum)\b/i.test(combined)) {
    return [
      {
        title: 'Turn action items into a checklist',
        prompt: 'Convert the action items in this memo into a clear owner-and-deadline checklist.',
      },
      {
        title: 'Shorten this memo to half length',
        prompt: 'Trim this memo to half its length while keeping every key decision and deadline intact.',
      },
    ];
  }

  if (/\bspeech\b/i.test(combined) && /\b(draft|write|deliver|ladies and gentlemen)\b/i.test(combined)) {
    return [
      {
        title: 'Write a stronger opening hook',
        prompt: 'Give me a stronger, more memorable opening hook for this speech.',
      },
      {
        title: 'Add speaker pacing and pause cues',
        prompt: 'Add subtle pacing and pause cues to this speech so it reads smoothly aloud.',
      },
    ];
  }

  if (/\breport\b/i.test(combined) && /^#{1,3}\s+/m.test(text)) {
    return [
      {
        title: 'Pull out a 5-bullet briefing',
        prompt: 'Distill this report into a crisp 5-bullet executive briefing.',
      },
      {
        title: 'Strengthen the recommendations',
        prompt: 'Make the recommendations in this report more concrete with clear priorities and next steps.',
      },
    ];
  }

  if (/\bemail\b/i.test(userLow) || /^subject:/im.test(text)) {
    return [
      {
        title: 'Shorten this email for mobile',
        prompt: 'Tighten this email so it reads cleanly in under 30 seconds on a phone.',
      },
      {
        title: 'Offer 3 stronger subject lines',
        prompt: 'Give me 3 sharper subject line options for this email.',
      },
    ];
  }

  if (/\bessay\b/i.test(combined)) {
    return [
      {
        title: 'Strengthen the thesis and conclusion',
        prompt: 'Sharpen the thesis statement and tie the conclusion of this essay back to it more forcefully.',
      },
      {
        title: shortTopic ? `Check flow on ${shortTopic}` : 'Tighten paragraph transitions',
        prompt: 'Improve the transitions between paragraphs in this essay and cut any repetitive phrasing.',
      },
    ];
  }

  // Maths / science / formula problems
  if (
    /\$\$|\\frac|\\mathbb|\\sum|\\sqrt|\bformula\b|\bequation\b|\btheorem\b|\bcalculus\b|\balgebra\b|\bsolve\b/i.test(
      text
    )
  ) {
    return [
      {
        title: 'Walk through a harder example',
        prompt: shortTopic
          ? `Walk me through a harder ${shortTopic} problem step by step.`
          : 'Walk me through a slightly harder problem using the exact same method.',
      },
      {
        title: shortTopic ? `Quiz me on ${shortTopic}` : 'Quiz me on this formula',
        prompt: shortTopic
          ? `Give me 3 quick practice questions on ${shortTopic} without showing the answers yet.`
          : 'Give me 3 quick practice questions using this formula without showing the answers yet.',
      },
    ];
  }

  // Coding / technical snippets
  if (/```[a-z]*\n/i.test(text) && !text.includes('```onenu-visual')) {
    const langMatch = text.match(/```([a-z0-9_+#-]+)/i);
    const lang =
      langMatch?.[1] && !/^(?:txt|text|md|markdown)$/i.test(langMatch[1])
        ? langMatch[1]
        : '';
    return [
      {
        title: lang ? `Check ${lang} edge cases` : 'Spot bugs and edge cases',
        prompt: lang
          ? `Review the ${lang} code above for subtle bugs, edge cases, and simpler ways to write it.`
          : 'Review the code above for subtle bugs, edge cases, and simpler ways to write it.',
      },
      {
        title: shortTopic ? `Add tests for ${shortTopic}` : 'Write unit tests for this code',
        prompt: 'Write concise, realistic unit tests covering the main path and edge cases of the code above.',
      },
    ];
  }

  // Only show fallback cards on general substantial replies when grounded in an extracted topic
  if (!shortTopic) return [];

  return [
    {
      title: `Quiz me on ${shortTopic}`,
      prompt: `Give me 3 quick questions to test my understanding of ${shortTopic} without revealing the answers yet.`,
    },
    {
      title: `Summarize ${shortTopic} in bullets`,
      prompt: `Summarize the essential takeaways about ${shortTopic} into 5 crisp bullet points.`,
    },
  ];
}
