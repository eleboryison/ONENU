import type { ChatMessage, ChatThread } from '../types/chat';

const GENERIC_GREETING_RE =
  /^(?:(?:hey|hi|hello|hiya|yo|sup|greetings|good\s+(?:morning|afternoon|evening|night)|howdy|onenu|ok|okay|k|yes|yeah|yep|nope|no|thanks|thank\s+you|thx|cool|nice|great|awesome|bye|goodbye)(?:[\s,!?.]+(?:onenu|there|friend|bro|sis|boss|mate|ai|assistant))*)[\s,!?.]*$/i;

const HOW_ARE_YOU_RE =
  /^(?:(?:hey|hi|hello|onenu)[,\s]+)*(?:how\s+(?:are\s+you|have\s+you\s+been|is\s+it\s+going|are\s+things|do\s+you\s+do)|what'?s\s+up|whats\s+up|how\s+u\s+doing|you\s+good)[?!.\s]*$/i;

export function isGenericGreetingText(raw: string): boolean {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return true;
  if (cleaned.toLowerCase() === 'new chat') return true;
  return GENERIC_GREETING_RE.test(cleaned) || HOW_ARE_YOU_RE.test(cleaned);
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function cleanPromptToCaption(raw: string, maxLen = 46): string {
  let cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>`~[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Strip casual greetings or polite filler prefixes at the start so the real topic leads.
  cleaned = cleaned
    .replace(
      /^(?:(?:hey|hi|hello|yo|ok|okay|please|onenu)[,!\s]+)+/i,
      ''
    )
    .replace(
      /^(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:help\s+me\s+)?/i,
      ''
    )
    .replace(
      /^(?:i\s+want\s+you\s+to|i\s+need\s+you\s+to|please\s+help\s+me\s+to|help\s+me\s+(?:to\s+)?|tell\s+me\s+(?:about\s+)?)\s*/i,
      ''
    )
    .replace(/[?.!]+$/g, '')
    .trim();

  if (!cleaned) {
    cleaned = raw.replace(/\s+/g, ' ').trim();
  }

  cleaned = capitalizeFirst(cleaned);
  if (cleaned.length <= maxLen) return cleaned;

  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > Math.floor(maxLen * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.trim()}…`;
}

export function deriveThreadTitle(text: string, hasImage: boolean): string {
  const trimmed = text.trim();
  if (trimmed && !isGenericGreetingText(trimmed)) {
    return cleanPromptToCaption(trimmed) || 'New chat';
  }
  if (hasImage) return 'Screen analysis';
  return 'New chat';
}

function summarizeAssistantGlimpse(text: string, maxLen = 60): string {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]+\$/g, ' ')
    .replace(/[#*_>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function findFirstSubstantiveUserMessage(messages: ChatMessage[]): ChatMessage | undefined {
  return messages.find(
    (m) => m.role === 'user' && m.text.trim().length > 0 && !isGenericGreetingText(m.text)
  );
}

export function getThreadSidebarCaption(thread: ChatThread): {
  title: string;
  preview: string;
} {
  const messages = Array.isArray(thread.messages) ? thread.messages : [];
  const storedTitle = (thread.title || '').trim();
  const hasStoredTopic =
    Boolean(storedTitle) &&
    storedTitle !== 'New chat' &&
    storedTitle !== 'Screen analysis' &&
    !isGenericGreetingText(storedTitle);

  const firstSubstantiveUser = findFirstSubstantiveUserMessage(messages);
  const hasAnyImage = messages.some((m) => m.images && m.images.length > 0);

  let title: string;
  if (hasStoredTopic) {
    title = cleanPromptToCaption(storedTitle) || storedTitle;
  } else if (firstSubstantiveUser) {
    title = cleanPromptToCaption(firstSubstantiveUser.text) || 'Conversation';
  } else if (hasAnyImage) {
    title = 'Screen & image analysis';
  } else {
    const firstAssistant = messages.find((m) => m.role === 'assistant' && m.text.trim());
    if (firstAssistant) {
      title = cleanPromptToCaption(firstAssistant.text, 44) || 'Quick check-in';
    } else {
      title = 'Quick check-in';
    }
  }

  // Pick a helpful glimpse line from the latest substantive message or assistant reply
  const reversed = [...messages].reverse();
  const latestSubstantiveUser = reversed.find(
    (m) =>
      m.role === 'user' &&
      m.text.trim() &&
      !isGenericGreetingText(m.text) &&
      cleanPromptToCaption(m.text) !== title
  );
  const latestAssistant = reversed.find(
    (m) => m.role === 'assistant' && m.text.trim().length > 0
  );

  let preview = '';
  if (latestSubstantiveUser) {
    preview = summarizeAssistantGlimpse(latestSubstantiveUser.text, 56);
  } else if (latestAssistant) {
    preview = summarizeAssistantGlimpse(latestAssistant.text, 56);
  } else if (messages.length > 0) {
    const countLabel = `${messages.length} ${messages.length === 1 ? 'message' : 'messages'}`;
    preview = countLabel;
  }

  return { title, preview };
}
