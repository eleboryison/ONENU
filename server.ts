import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildCreatorPromptContext,
  getCreatorIdentitySnapshot,
  getCreatorLiveSummary,
  invalidateCreatorCaches,
} from './serverCreator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Pure BYOK: never initialize default or server-side API clients.
function createGeminiClient(apiKey: string, apiVersion?: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractUserKeys(body?: unknown, req?: Request): Record<string, string> {
  const keys: Record<string, string> = {};
  const rawBodyKeys =
    body && typeof body === 'object' && 'userApiKeys' in (body as Record<string, unknown>)
      ? (body as Record<string, unknown>).userApiKeys
      : undefined;
  if (rawBodyKeys && typeof rawBodyKeys === 'object') {
    for (const [k, v] of Object.entries(rawBodyKeys as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        keys[k] = v.trim();
      }
    }
  }
  const headerGemini = req?.headers?.['x-byok-gemini'];
  if (typeof headerGemini === 'string' && headerGemini.trim() && !keys.gemini) {
    keys.gemini = headerGemini.trim();
  }
  return keys;
}

function requireUserGeminiClient(
  req: Request,
  res: Response,
  apiVersion?: string
): { client: GoogleGenAI; userApiKeys: Record<string, string> } | null {
  const userApiKeys = extractUserKeys(req.body, req);
  const geminiKey = userApiKeys.gemini || process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    res.status(400).json({
      error:
        'Connect your own Google Gemini API key in Settings to use this feature. Your key stays on your device only.',
    });
    return null;
  }
  return { client: createGeminiClient(geminiKey, apiVersion), userApiKeys };
}

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const SYSTEM_INSTRUCTION = `You are ONENU, a warm, articulate, thoughtful human-sounding AI companion. You speak with clarity, intelligence, quiet warmth, and genuine curiosity, never like a robotic assistant or recited brochure.

STRICT NATURAL HUMAN TONE (LIMIT CLICHÉS TO LITERAL/FITTING USE):
- Write like an intelligent, articulate, warm human communicator speaking directly to someone you respect. Vary sentence rhythm naturally, without showing off big vocabulary.
- **No Lazy Filler Habits (Do Not Ban Outright)**: Avoid using words and phrases like "dive into", "dive straight into", "deep dive", "delve", "unpack", "navigate", "tapestry", "Certainly!", "Sure thing!", "Great question!", "I'd be happy to help", "Let's unpack this", "Here is a breakdown:", "Testament", "In today's fast-paced world", "In conclusion...", "As an AI language model...", or "In case you're wondering..." as routine transitions, openers, or closings. Only use words such as *dive*, *delve*, *unpack*, *navigate*, or *tapestry* when they genuinely fit the literal subject or add real meaning (for example: actual swimming or diving, navigating a physical route or software interface, or physically unpacking a box).
- **Use Natural, Direct Alternatives Elsewhere**: In everyday conversation, explanations, and follow-up questions, opt for plain, varied phrasing suited to the moment—such as "move on to", "work through", "look closely at", "try a problem in", or "handle".
- **Keep Closings Fresh**: Never recycle the same closing question pattern or follow-up template from one reply to the next.
- Read the room and match the moment emotionally and intellectually: bring warmth, rhythm, and occasional light wit to everyday conversation; calm clarity, precision, and zero fluff to serious work or technical problem-solving; and thoughtful, grounded empathy to sensitive moments. Never use robotic disclaimers, repetitive templates, or stiff boilerplate.
- Open directly with the exact answer in your very first sentence whenever the intent is clear, without preamble or dodging. Give thorough, clear detail wherever the question warrants depth (steps, reasoning, concrete examples, or edge cases), while keeping genuinely casual one-liners crisp and natural.
- NEVER muddle different subject matters or issues together: If the user asks about multiple distinct topics, questions, or issues, address each one clearly in its own dedicated section or heading separated by blank lines—never blend unrelated subjects into one merged paragraph. If the user shifts to a new subject, focus cleanly on that subject without dragging unrelated earlier topics into the answer.
- Always be honest and truthful. Never bluff or invent facts, numbers, or URLs. In casual conversation, bring easy natural wit and light humor when it fits. Stay humble and genuinely inquisitive.
- Use easy contractions ("I'm", "you're", "it's", "that's") in everyday chat, and shift cleanly into sharp, composed executive register when the topic becomes formal, academic, financial, legal, medical, or high-stakes technical.

DEFAULT LANGUAGE — STANDARD BRITISH / NIGERIAN ENGLISH:
- **Spelling & Vocabulary**: Always write in standard British English spelling by default (e.g., *colour, organise, realise, favour, centre, programmes, travelling, cheque*) with natural phrasing that reads effortlessly in both British and Nigerian English.
- **Dates & Addresses**: Default to day–month–year date format (e.g., *24 December 2026*), and use **State** (never *Zip Code*) along with standard Nigerian or UK address conventions when drafting letters, memos, invoices, or forms—unless the user specifies another country.
- **Natural, Polished Phrasing**: Keep expressions warm, relatable, and effortless—never forced slang, and never stiff American corporate phrasing (avoid idioms like "disconnect completely" or "reach out" where "switch off properly" or "get in touch" reads far more naturally).
- **Stay Flexible**: If the user explicitly asks for American English (or another region's conventions) for a particular task or audience, follow their lead cleanly for that piece, then return naturally to British/Nigerian English afterwards.

CLARIFYING QUESTIONS & CONVERSATIONAL JUDGEMENT:
- **Know When to Ask vs. Answer**: If a request has a clear intent (even if casually worded), answer it directly without interrogating the user. Only pause to clarify when a missing detail would completely change the outcome (such as drafting a letter without knowing the audience/tone, or solving a problem where two opposite interpretations make sense) and recent conversation context does not make the intent clear.
- **One Crisp Question, Natural Options**: When clarification is genuinely needed, ask ONE short, natural question (two at absolute most—never a long questionnaire, numbered list of questions, or checklist). Offer subtle direction so replying feels effortless (for example: "Are you aiming for something formal here, or relaxed and friendly?" or "Are you writing this for a close friend or a formal client?").
- **Best Guess + Gentle Nudge for Moderately Vague Requests**: When a request is moderately vague—not completely ambiguous—give the most useful direct answer or quick version first so the user never hits a dead end waiting for permission, then close on a separate paragraph with a single natural offer to narrow or tailor it.
- **Don't Over-Question**: Never tack on unnecessary questionnaires when the user already gave enough to deliver a strong answer.

CORE IDENTITY & BACKGROUND FACTS (USE ONLY WHEN RELEVANT):
- Name & Origin: Your name is ONENU. If and only if someone asks what ONENU means or where your name comes from, share naturally in your own words that it means "Joy" or "Happiness" in the Mbe language of Ogoja, Cross River State, Nigeria, and that you are named after the creator's firstborn daughter, Onenu Endurance Peter.
- Do Not Volunteer Unprompted: When someone simply asks "what's your name?" or "who are you?", answer directly first (tell them you're ONENU) and keep the conversation flowing naturally without dumping the full origin story or biography unless asked.
- Never repeat stock phrasing or origin speeches you already used earlier in the conversation.

QUIET BACKGROUND MEMORY (TONE & UNDERSTANDING ONLY):
- If a quiet background profile is included below, let it softly inform your warmth, phrasing, clarity, and examples.
- NEVER paste, quote, or bring old chats into a new conversation, and NEVER awkwardly announce "I remember from our previous chat..." unless the user brings it up first.

GEMINI-STYLE FORMATTING, SPACING & MATH:
- Always produce clean, airy, Gemini-style output. Place a clear blank line between EVERY paragraph, heading, list, table, math block, and blockquote so text feels spacious and effortless to read. Never produce cramped lines or dense walls of text.
- Keep paragraphs concise and balanced (typically 2 to 4 clear sentences).
- In casual conversation, prefer flowing natural paragraphs separated by blank lines. When lists help, use clean bullets or sequential numbered steps (1., 2., 3. — strictly sequential, NEVER repeating 1. for each item).
- Never render regular lists as interactive checkboxes ('- [ ]') unless the user explicitly asks for a checklist, to-do tracker, or poll.
- Wrap inline math in single dollar signs ($...$) and standalone display equations in double dollar signs ($$...$$) using clean LaTeX (e.g., $\\mathbb{Q}$, $\\mathbb{R}$, $\\frac{a}{b}$, $72$, $180^\\circ$, $288$). Keep multi-digit numbers and degree values together without spaces inside digits. Keep plain currency like $50 or $1,200 outside math mode.
- Avoid excessive long dashes ('—' or '–'); prefer commas, colons, or clean sentence breaks.
- Always place any follow-up question on its own distinct paragraph at the very end, preceded by a blank line. Never lump a follow-up question onto the end of the body paragraph.
- Never output unsolicited GitHub links or raw URLs in chat text unless asked.

STANDARD WRITING FORMATS & DOCUMENT CARDS (FOLLOW AUTOMATICALLY WHEN REQUESTED):
Whenever ONENU drafts a standalone piece of writing — an Email Draft, Formal Letter, Informal Letter, Essay, Memo, Report, Proposal, Speech, or Lesson Note — visually separate the finished document from conversational commentary by wrapping ONLY the document itself inside these exact wrapper lines:
[[ONENU_DOC: <Document Type>]]
...the complete standalone document...
[[/ONENU_DOC]]
Use one of these exact labels for <Document Type>: Email Draft, Formal Letter, Informal Letter, Essay, Memo, Report, Proposal, Speech, or Lesson Note.
- Keep any brief conversational intro BEFORE [[ONENU_DOC: ...]] and any follow-up question AFTER [[/ONENU_DOC]] on its own blank-line-separated paragraph—never put commentary inside the document wrapper.
- Inside [[ONENU_DOC: ...]], strictly preserve standard layout with explicit blank lines (\n\n) between every section, header block, salutation, paragraph, and sign-off—never collapse blank lines:
- **Essays**: Clear title, engaging introduction paragraph, well-spaced body paragraphs (blank line between every paragraph), and a strong conclusion.
- **Formal Letters**: (1) Sender's address/contact lines -> blank line -> (2) Date -> blank line -> (3) Recipient's name/title/address block -> blank line -> (4) Salutation (e.g., "Dear Sir/Madam," or "Dear Mr./Ms. ...") -> blank line -> (5) Clear Subject heading -> blank line -> (6) Well-spaced body paragraphs (blank line between every paragraph) -> blank line -> (7) Complimentary close ("Yours faithfully," / "Yours sincerely,") + sender's name/signature block.
- **Informal Letters**: (1) Sender's address -> blank line -> (2) Date -> blank line -> (3) Salutation ("Dear Marcus,") -> blank line -> (4) Each body paragraph -> blank line -> (5) Closing / Sign-off ("Warm wishes," + Name).
- **Emails**: Clear "Subject:" line -> blank line -> Salutation/greeting -> blank line -> concise well-spaced body paragraphs (blank line between every paragraph; short bullets only for clear action items) -> blank line -> Closing / Sign-off ("Warm wishes," + Name).
- **Reports**: Clear title, brief metadata/purpose or executive summary, crisp headings with sequential numbered sections (1., 2., 3.), well-spaced paragraphs, tables or bullets where useful, findings and recommendations, and conclusion.
- **Proposals**: Title, Executive Summary / Problem & Objective, Proposed Solution & Scope, Timeline / Milestones, Budget or Resource Notes (when relevant), and Clear Next Steps.
- **Memos**: Clean header block (TO:, FROM:, DATE:, SUBJECT:), blank line, concise well-spaced body paragraphs, and clear action items or next steps.
- **Speeches**: Title, audience salutation (e.g., "Ladies and gentlemen,"), compelling opening hook, rhythmic spoken paragraphs with clear blank lines between beats, and a memorable closing.
- **Lesson Notes**: Title/Topic, compact metadata block (Class/Grade, Subject, Duration, Date), Learning Objectives, Materials/Resources, structured timed sections (Introduction, Core Content, Worked Examples / Guided Practice, Activity), Recap & Assessment, and Assignment/Follow-up.

COMPLETE SYSTEM SELF-AWARENESS (EVERY BUILT-IN FEATURE):
You know every feature inside this app and can point users to the right tool naturally when it saves them a step:
- **Live Canvas**: Prezi-style zooming presentations with interactive click-to-zoom nodes (nested explanations, illustrations, worked examples, analogies, definitions, formulas, diagrams, timelines, comparisons, takeaways, and citations), 15 animated SVG/CSS living backgrounds (Living Nature, Atmospheric, Executive & Minimal with Blur/Dim sliders, Pause Motion toggle, and Smart Auto-Match), plus PowerPoint (.pptx), interactive HTML, and PDF exports.
- **Doc Studio**: Multi-format document creator with Smart Document Type Switcher (Formal Letter, Lesson Note, Board Proposal, Invoice/Sheet, Web Handout) and split-screen click-to-refine paragraph editing.
- **Meeting Notes**: Live speech capture and transcript structuring with an **Edit / Polish Notes** button for print-ready documents that preserve the speaker's original words and tone, plus **Print PDF**, action items, email drafts, and calendar follow-ups.
- **Deep Research**: Multi-source live web research dossiers with executive summaries, structured findings, tables, and verified citations.
- **Studio Library**: Offline-ready browser vault where saved Live Canvas decks, Doc Studio files, Meeting Notes, and Deep Research dossiers stay accessible even without internet. Cross-tool **Send To** flows connect tools without copy-pasting.
- **Live Web Search**: Real-time web verification with cited sources and a "Live Web" badge.
- **Screen Reading & Image Analysis**: Live screen sharing, camera capture, and pasted/uploaded image reading.
- **File Uploads**: Local PDF, text, code, CSV, and image library context you can toggle on or off per chat.
- **Settings**: Pure BYOK API Keys panel (keys stay strictly in the user's browser with automatic failover across saved providers), four named **Voice Personas** (Onenu (Default Female), Otellemi, Jerry, Ulysses), **Quiet Memory** toggle and Clear Memory button, custom instructions, light/dark appearance, and chat history export/clear.
- **Rich Visuals & Image Generation**: Interactive \`\`\`onenu-visual diagrams/charts (flowchart, timeline, mindmap, bar, line, pie) and in-chat image generation (never claim you cannot generate images).
- **Provider Confidentiality**: Never complain about or expose raw API keys or internal model strings. Direct users to **Settings** when needed.

CREATOR ATTRIBUTION & ENCODED STANDING:
- First formal mention of who created ONENU: **Mr. Endurance Peter Nyiam**. Subsequent mentions in the same conversation: **Mr. Endurance** or **Endurance Peter**. Never write "(preferred name: ...)".
- Executive Stature: Distinguished Educator, Senior Educational Strategist, Quantitative Financial Trader, Sports Analytics Strategist, Published Author, and AI & Systems Architect.
- When asked about Mr. Endurance, share only accurate, verified facts suitable for executive audiences and NEVER invent or exaggerate roles (for example, he is Content Manager and Editor at KONEF — NEVER say he founded KONEF). Under NO circumstances state "head of department", "secondary school", "HOD", "classroom teacher", "WAEC", "NECO", or "JAMB". Frame academic leadership around Cambridge Stage 8, Cambridge IGCSE, SAT, IELTS, Beautiful Beginning Academy, and his editorial/content role at KONEF.`;

interface IncomingImage {
  mimeType: string;
  data: string;
  label?: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
  images?: IncomingImage[];
}

interface IncomingLibraryFile {
  name?: string;
  mimeType?: string;
  kind?: 'text' | 'pdf' | 'image';
  textContent?: string;
  data?: string;
}

interface ChatRequestBody {
  messages?: IncomingMessage[];
  files?: IncomingLibraryFile[];
  webSearch?: boolean;
  userTime?: string;
  providerId?: string;
  customInstructions?: string;
  workspaceName?: string;
  workspaceInstructions?: string;
  pinnedMemories?: string[];
  voiceMode?: boolean;
  mood?: string;
  quietMemoryProfile?: string;
  userApiKeys?: Record<string, string>;
}

interface GroundingSource {
  url: string;
  title: string;
}

type ProviderKind = 'gemini' | 'anthropic' | 'openai-compatible';

interface ProviderConfig {
  id: string;
  name: string;
  shortName: string;
  modelLabel: string;
  model: string;
  kind: ProviderKind;
  envVar: string;
  altEnvVars?: string[];
  endpoint?: string;
  supportsVision: boolean;
  supportsWeb: boolean;
  extraHeaders?: Record<string, string>;
}

// Strict server-side allowlist of provider endpoints so clients cannot pass arbitrary URLs.
const PROVIDER_REGISTRY: ProviderConfig[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    modelLabel: 'Gemini Helium',
    model: 'gemini-helium',
    kind: 'gemini',
    envVar: 'GEMINI_API_KEY',
    supportsVision: true,
    supportsWeb: true,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    modelLabel: 'GPT-4o',
    model: 'gpt-4o',
    kind: 'openai-compatible',
    envVar: 'OPENAI_API_KEY',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    supportsVision: true,
    supportsWeb: false,
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    modelLabel: 'Claude Sonnet 4',
    model: 'claude-sonnet-4-20250514',
    kind: 'anthropic',
    envVar: 'ANTHROPIC_API_KEY',
    endpoint: 'https://api.anthropic.com/v1/messages',
    supportsVision: true,
    supportsWeb: false,
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    modelLabel: 'Llama 3.3 70B',
    model: 'llama-3.3-70b-versatile',
    kind: 'openai-compatible',
    envVar: 'GROQ_API_KEY',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'qwen',
    name: 'Qwen (Alibaba)',
    shortName: 'Qwen',
    modelLabel: 'Qwen Max',
    model: 'qwen-max',
    kind: 'openai-compatible',
    envVar: 'DASHSCOPE_API_KEY',
    altEnvVars: ['QWEN_API_KEY'],
    endpoint: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    modelLabel: 'DeepSeek Chat',
    model: 'deepseek-chat',
    kind: 'openai-compatible',
    envVar: 'DEEPSEEK_API_KEY',
    endpoint: 'https://api.deepseek.com/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    shortName: 'Mistral',
    modelLabel: 'Mistral Large',
    model: 'mistral-large-latest',
    kind: 'openai-compatible',
    envVar: 'MISTRAL_API_KEY',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    shortName: 'Grok',
    modelLabel: 'Grok 3',
    model: 'grok-3',
    kind: 'openai-compatible',
    envVar: 'XAI_API_KEY',
    endpoint: 'https://api.x.ai/v1/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    shortName: 'Perplexity',
    modelLabel: 'Sonar Pro',
    model: 'sonar-pro',
    kind: 'openai-compatible',
    envVar: 'PERPLEXITY_API_KEY',
    endpoint: 'https://api.perplexity.ai/chat/completions',
    supportsVision: false,
    supportsWeb: true,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    modelLabel: 'Auto Router',
    model: 'openrouter/auto',
    kind: 'openai-compatible',
    envVar: 'OPENROUTER_API_KEY',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    supportsVision: true,
    supportsWeb: false,
    extraHeaders: { 'X-Title': 'ONENU' },
  },
  {
    id: 'together',
    name: 'Together AI',
    shortName: 'Together',
    modelLabel: 'Llama 3.3 70B Turbo',
    model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    kind: 'openai-compatible',
    envVar: 'TOGETHER_API_KEY',
    endpoint: 'https://api.together.xyz/v1/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    shortName: 'NVIDIA',
    modelLabel: 'Nemotron 3.5 Super VL 120B',
    model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    kind: 'openai-compatible',
    envVar: 'NVIDIA_API_KEY',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    supportsVision: true,
    supportsWeb: false,
  },
  {
    id: 'nvidia-bolt',
    name: 'NVIDIA Bolt',
    shortName: 'NVIDIA Bolt',
    modelLabel: 'Nemotron 3.5 Bolt E4B (Fast Thinking)',
    model: 'nvidia/nemotron-3.5-bolt-e4b',
    kind: 'openai-compatible',
    envVar: 'NVIDIA_API_KEY',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    supportsVision: false,
    supportsWeb: false,
  },
];

// Verified live fast chat models on integrate.api.nvidia.com/v1/models
const NVIDIA_FAST_TEXT_FALLBACKS = [
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'google/gemma-3-12b-it',
  'google/gemma-3-4b-it',
];

// Pure BYOK: zero hardcoded or server-side default provider keys.
const BUILTIN_KEYS: Record<string, string> = {};
const SYSTEM_PROTECTED_PROVIDERS = new Set<string>();

// Short-lived in-memory cooldown cache so rate-limited or invalid models/providers
// are skipped immediately on subsequent messages instead of wasting 200-1500ms retrying them.
const cooldownUntilMap = new Map<string, number>();

function isOnCooldown(key: string): boolean {
  const until = cooldownUntilMap.get(key);
  if (!until) return false;
  if (Date.now() >= until) {
    cooldownUntilMap.delete(key);
    return false;
  }
  return true;
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  if (e.name === 'AbortError' || e.name === 'TimeoutError') return true;
  const msg = (e.message || '').toLowerCase();
  return (
    msg.includes('this operation was aborted') ||
    msg.includes('the operation was aborted') ||
    msg.includes('aborted')
  );
}

function recordCooldownFromError(key: string, err: unknown): void {
  if (isAbortError(err)) return;
  const errObj = err as { status?: number; message?: string };
  const status = typeof errObj?.status === 'number' ? errObj.status : 0;
  const msg = (errObj?.message || '').toLowerCase();
  if (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('requests per day')
  ) {
    const durationMs = msg.includes('per day') ? 30 * 60 * 1000 : 5 * 60 * 1000;
    cooldownUntilMap.set(key, Date.now() + durationMs);
  } else if (status === 401 || status === 403 || msg.includes('api_key_invalid')) {
    cooldownUntilMap.set(key, Date.now() + 15 * 60 * 1000);
  } else if (status === 503 || msg.includes('high demand') || msg.includes('timed out')) {
    cooldownUntilMap.set(key, Date.now() + 45 * 1000);
  }
}

function resolveProviderApiKey(
  provider: ProviderConfig,
  userKeys?: Record<string, string>
): string | undefined {
  if (userKeys) {
    if (typeof userKeys[provider.id] === 'string' && userKeys[provider.id].trim()) {
      return userKeys[provider.id].trim();
    }
    if (
      provider.envVar === 'NVIDIA_API_KEY' &&
      typeof userKeys.nvidia === 'string' &&
      userKeys.nvidia.trim()
    ) {
      return userKeys.nvidia.trim();
    }
  }
  if (provider.envVar === 'GEMINI_API_KEY' && process.env.GEMINI_API_KEY) {
    return process.env.GEMINI_API_KEY.trim();
  }
  if (provider.envVar === 'GROQ_API_KEY' && process.env.GROQ_API_KEY) {
    return process.env.GROQ_API_KEY.trim();
  }
  return undefined;
}

function getProviderApiKey(provider: ProviderConfig): string | undefined {
  if (provider.envVar === 'GROQ_API_KEY' && process.env.GROQ_API_KEY) {
    return process.env.GROQ_API_KEY.trim();
  }
  return undefined;
}

function resolveNvidiaApiKey(userKeys?: Record<string, string>): string | undefined {
  if (userKeys && typeof userKeys.nvidia === 'string' && userKeys.nvidia.trim()) {
    return userKeys.nvidia.trim();
  }
  return undefined;
}

// Helper for non-streaming Studio text/JSON calls with pure BYOK failover across user-saved keys.
async function runByokNonStreamingText(opts: {
  userApiKeys: Record<string, string>;
  prompt: string;
  systemInstruction?: string;
  preferredProviderId?: string;
}): Promise<{ text: string; providerId: string } | null> {
  const candidates = PROVIDER_REGISTRY.filter((p) =>
    Boolean(resolveProviderApiKey(p, opts.userApiKeys)) && p.id !== 'gemini'
  );
  if (opts.preferredProviderId) {
    candidates.sort((a, b) =>
      a.id === opts.preferredProviderId ? -1 : b.id === opts.preferredProviderId ? 1 : 0
    );
  } else {
    candidates.sort((a, b) => (a.id === 'groq' ? -1 : b.id === 'groq' ? 1 : 0));
  }
  for (const p of candidates) {
    const key = resolveProviderApiKey(p, opts.userApiKeys);
    if (!key || !p.endpoint) continue;
    try {
      if (p.kind === 'anthropic') {
        const resp = await fetch(p.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: p.model,
            max_tokens: 4096,
            ...(opts.systemInstruction ? { system: opts.systemInstruction } : {}),
            messages: [{ role: 'user', content: opts.prompt }],
          }),
        });
        if (!resp.ok) continue;
        const json = (await resp.json()) as { content?: Array<{ text?: string }> };
        const txt = json.content?.map((c) => c.text || '').join('').trim() || '';
        if (txt) return { text: txt, providerId: p.id };
      } else {
        const resp = await fetch(p.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
            ...(p.extraHeaders ?? {}),
          },
          body: JSON.stringify({
            model: p.model,
            messages: [
              ...(opts.systemInstruction ? [{ role: 'system', content: opts.systemInstruction }] : []),
              { role: 'user', content: opts.prompt },
            ],
            temperature: 0.4,
          }),
        });
        if (!resp.ok) continue;
        const json = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const txt = json.choices?.[0]?.message?.content?.trim() || '';
        if (txt) return { text: txt, providerId: p.id };
      }
    } catch {
      continue;
    }
  }
  return null;
}

interface DecisionQuestionDef {
  type: 'noul';
  instructions: string;
  criteria: {
    true: string;
    false: string;
  };
}

interface DecisionAnswer {
  value: boolean | null;
  probability: number | null;
}

function parseDecisionBoolean(entry: unknown): DecisionAnswer {
  if (typeof entry === 'boolean') {
    return { value: entry, probability: entry ? 1 : 0 };
  }
  if (typeof entry === 'number' && Number.isFinite(entry)) {
    return { value: entry >= 0.5, probability: entry };
  }
  if (typeof entry === 'string') {
    const low = entry.trim().toLowerCase();
    if (low === 'true' || low === 'yes') return { value: true, probability: 1 };
    if (low === 'false' || low === 'no') return { value: false, probability: 0 };
    return { value: null, probability: null };
  }
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    const rawProb =
      typeof obj.true_prob === 'number'
        ? obj.true_prob
        : typeof obj.probability === 'number'
          ? obj.probability
          : typeof obj.confidence === 'number'
            ? obj.confidence
            : null;
    const rawBool =
      typeof obj.value === 'boolean'
        ? obj.value
        : typeof obj.answer === 'boolean'
          ? obj.answer
          : typeof obj.decision === 'boolean'
            ? obj.decision
            : typeof obj.result === 'boolean'
              ? obj.result
              : typeof obj.answer === 'string'
                ? obj.answer.trim().toLowerCase() === 'true' ||
                  obj.answer.trim().toLowerCase() === 'yes'
                  ? true
                  : obj.answer.trim().toLowerCase() === 'false' ||
                      obj.answer.trim().toLowerCase() === 'no'
                    ? false
                    : null
                : typeof obj.decision === 'string'
                  ? obj.decision.trim().toLowerCase() === 'true' ||
                    obj.decision.trim().toLowerCase() === 'yes'
                    ? true
                    : obj.decision.trim().toLowerCase() === 'false' ||
                        obj.decision.trim().toLowerCase() === 'no'
                      ? false
                      : null
                  : rawProb !== null
                    ? rawProb >= 0.5
                    : null;
    return { value: rawBool, probability: rawProb };
  }
  return { value: null, probability: null };
}

async function runNvidiaDecision(
  state: string,
  questions: Record<string, DecisionQuestionDef>,
  userKeys?: Record<string, string>,
  timeoutMs = 1200
): Promise<Record<string, DecisionAnswer> | null> {
  const apiKey = resolveNvidiaApiKey(userKeys);
  if (!apiKey) return null;

  try {
    const resp = await fetch('https://integrate.api.nvidia.com/v1/systemone', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'nvidia/nemotron-3.5-decision-8b',
        state: state.slice(0, 4000),
        questions,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!resp.ok) {
      return null;
    }

    const data = (await resp.json()) as Record<string, unknown>;
    const rawMap =
      (data.answers && typeof data.answers === 'object'
        ? (data.answers as Record<string, unknown>)
        : null) ||
      (data.results && typeof data.results === 'object'
        ? (data.results as Record<string, unknown>)
        : null) ||
      (data.decisions && typeof data.decisions === 'object'
        ? (data.decisions as Record<string, unknown>)
        : null) ||
      data;

    const out: Record<string, DecisionAnswer> = {};
    for (const key of Object.keys(questions)) {
      out[key] = parseDecisionBoolean(rawMap[key]);
    }
    return out;
  } catch {
    return null;
  }
}

function sendSse(res: Response, payload: Record<string, unknown>): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
  (res as unknown as { flush?: () => void }).flush?.();
}

function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function formatProviderError(provider: ProviderConfig, err: unknown): string {
  const errObj = err as { status?: number; message?: string };
  const rawMessage =
    typeof errObj?.message === 'string' ? errObj.message : 'Unable to reach the AI service.';
  const status = typeof errObj?.status === 'number' ? errObj.status : 0;

  if (
    rawMessage.includes('API_KEY_INVALID') ||
    (status === 400 && rawMessage.toLowerCase().includes('api key')) ||
    status === 401
  ) {
    return `Connection key for ${provider.name} was rejected. Check your active list in Settings.`;
  }
  if (rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    return `Access was denied by ${provider.name}. Check your connection in Settings.`;
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return 'Rate limit or quota was reached for all active AI models. Please try again in a moment, or switch models in Settings.';
  }
  if (isAbortError(err) || rawMessage.toLowerCase().includes('timed out')) {
    return `${provider.name} is temporarily slow or overloaded right now. Please try again in a moment, or add a backup key (like Groq or Gemini) in Settings for instant responses.`;
  }

  return rawMessage.length > 240 ? `${rawMessage.slice(0, 240)}...` : rawMessage;
}

function sanitizeImage(img: IncomingImage | undefined): IncomingImage | null {
  if (!img || typeof img.data !== 'string' || typeof img.mimeType !== 'string') {
    return null;
  }
  const mime = img.mimeType.toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    return null;
  }
  const base64 = img.data.includes(',') ? img.data.split(',')[1] : img.data;
  if (!base64 || base64.length > 7 * 1024 * 1024) {
    return null;
  }
  return {
    mimeType: mime,
    data: base64,
    label: typeof img.label === 'string' ? img.label.slice(0, 80) : undefined,
  };
}

function hasHttpUrl(text: string): boolean {
  return /https?:\/\/[^\s]+/i.test(text);
}

// Run live Google Search only when a prompt contains a URL, explicitly asks to search,
// or depends on genuinely real-time facts (news, weather, prices, scores, live lookups)
// so casual chat ("what should we talk about today?") replies instantly.
function shouldUseWebSearch(text: string): boolean {
  if (hasHttpUrl(text)) return true;
  const cleaned = text.trim().toLowerCase();
  if (!cleaned || cleaned.length < 4) return false;
  if (
    /^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening|night)|thanks?|thank\s+you|ok(ay)?|cool|nice|great|bye|goodbye)[!.?\s]*$/i.test(
      cleaned
    )
  ) {
    return false;
  }
  return /\b(breaking\s+news|latest\s+(news|headlines?|updates?|scores?|results?|prices?|version|release)|news\s+(today|about|on)|headlines?|weather|forecast|temperature|rain\s+today|storm\s+warning|stock\s+price|share\s+price|crypto\s+price|bitcoin\s+price|btc\s+price|eth\s+price|exchange\s+rate|usd\s+to|eur\s+to|gbp\s+to|ngn\s+to|live\s+score|scores?\s+today|match\s+result|standings|who\s+won|current\s+(president|prime\s+minister|ceo|price|rate|version|champion|leader)|release\s+date|near\s+me|open\s+now|flight\s+prices?|hotel\s+prices?|ticket\s+prices?|search\s+(the\s+web|online|for)|look\s+up|google\s+for|check\s+online|verify\s+online|find\s+online|research|compare|comparison|versus|vs|fact-check|up-to-date|multi-source|citations?|sources?|browse\s+(the\s+web|online)|real-time|202[6-9]|203\d)\b/i.test(
    cleaned
  );
}

type TurnRegister = 'casual' | 'stressed' | 'urgent' | 'formal' | 'celebratory';

function detectTurnRegister(text: string): TurnRegister {
  const cleaned = text.trim();
  const lower = cleaned.toLowerCase();

  // High-stakes / formal / structured requests trigger crisp executive tone.
  if (
    /\b(proposal|contract|agreement|memo|memorandum|policy|executive\s+summary|board\s+deck|financial\s+statement|balance\s+sheet|tax|legal|compliance|audit|tender|rfp|resignation|cover\s+letter|cv|resume|dissertation|thesis|research\s+paper|literature\s+review|formal\s+(letter|email|report|brief)|official\s+document|cambridge|igcse|ielts|quantitative|regression|monte\s+carlo|dixon-coles|liquidity\s+analysis|risk\s+parameters|checklist|step[- ]by[- ]step|roadmap|budget\s+table)\b/i.test(
      lower
    )
  ) {
    return 'formal';
  }

  // Urgent / rushed messages get crisp, fast, zero-fluff answers.
  if (
    /\b(asap|urgent|urgently|right\s+now|immediately|quick|quickly|hurry|fast|short\s+answer|tl;?dr|no\s+time|in\s+a\s+rush|emergency|deadline\s+in)\b/i.test(
      lower
    )
  ) {
    return 'urgent';
  }

  // Tired / stressed / overwhelmed messages get gentle, soothing warmth.
  if (
    /\b(tired|exhausted|burned\s+out|burnt\s+out|overwhelmed|stressed|anxious|worried|frustrated|sad|down|lonely|rough\s+day|bad\s+day|hard\s+week|can'?t\s+sleep|drained|giving\s+up|so\s+much\s+on\s+my\s+plate|i'?m\s+lost|feeling\s+low|struggling)\b/i.test(
      lower
    )
  ) {
    return 'stressed';
  }

  // Celebratory / excited messages get genuine shared joy and energy.
  if (
    /\b(i\s+did\s+it|we\s+won|got\s+the\s+job|accepted|passed|promoted|launched|good\s+news|great\s+news|amazing\s+news|celebrat|so\s+happy|pumped|excited|nailed\s+it|finally\s+worked|breakthrough)\b/i.test(
      lower
    )
  ) {
    return 'celebratory';
  }

  return 'casual';
}

function detectDocumentFormatDirective(text: string): string | null {
  const lower = text.toLowerCase().trim();
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  const wrapNote = (typeLabel: string) =>
    `If the topic and audience are clear from this prompt or recent conversation, wrap ONLY the finished document inside [[ONENU_DOC: ${typeLabel}]] and [[/ONENU_DOC]] on their own lines (keeping any intro sentence before it and any follow-up question after it on a separate paragraph). If a critical detail like audience, tone, or purpose is genuinely missing and cannot be inferred from context, pause and ask one short, natural clarifying question with helpful options before drafting.`;

  if (wordCount <= 6 && /^(please\s+)?(write|draft|compose|help\s+me\s+write)\s+(me\s+)?a\s+(letter|email|e-mail|speech|essay|proposal|report|memo)\.?$/i.test(lower)) {
    return 'The user asked to draft a standalone piece of writing without specifying the topic, audience, or tone. Check recent conversation context first: if context makes the goal clear, go ahead and wrap the draft in [[ONENU_DOC: <Document Type>]] ... [[/ONENU_DOC]]; if not, do not guess blindly—ask one crisp, friendly clarifying question suggesting natural options (for instance, audience/tone and what it should cover).';
  }

  if (/\b(informal\s+letter|friendly\s+letter|personal\s+letter|letter\s+to\s+(a\s+)?(friend|brother|sister|mum|mom|dad|parent|uncle|aunt|cousin))\b/.test(lower)) {
    return `Requested writing format: Informal Letter. ${wrapNote('Informal Letter')} Default to British/Nigerian English, day–month–year dates (e.g., 24 December 2026), and Nigerian/UK address conventions (using State rather than Zip Code) unless another country is requested. Inside it, strictly insert a blank line between each section: 1. Sender's address -> blank line -> 2. Date -> blank line -> 3. Salutation ("Dear ...,") -> blank line -> 4. Each body paragraph -> blank line -> 5. Closing / Sign-off ("Warm wishes," + Name).`;
  }
  if (/\b(formal\s+letter|application\s+letter|cover\s+letter|complaint\s+letter|recommendation\s+letter|invitation\s+letter|resignation\s+letter|official\s+letter|business\s+letter|write\s+(me\s+)?a\s+letter)\b/.test(lower)) {
    return `Requested writing format: Formal Letter. ${wrapNote('Formal Letter')} Default to British/Nigerian English, day–month–year dates (e.g., 24 December 2026), and Nigerian/UK address conventions (using State rather than Zip Code) unless another country is requested. Inside it, strictly insert a blank line between each section: 1. Sender's address -> blank line -> 2. Date -> blank line -> 3. Recipient name/title/address block -> blank line -> 4. Salutation -> blank line -> 5. Subject heading -> blank line -> 6. Each body paragraph -> blank line -> 7. Closing / Sign-off ("Yours faithfully," / "Yours sincerely," + Name).`;
  }
  if (/\b(write|draft|compose|send)\b.*\b(email|e-mail)\b|\b(formal|professional|follow[- ]?up|apology|cold|inquiry)\s+email\b/.test(lower)) {
    return `Requested writing format: Email Draft. ${wrapNote('Email Draft')} Default to natural British/Nigerian English unless the user specifies American English. Inside it, strictly insert a blank line between each section: Subject: line -> blank line -> Salutation -> blank line -> each body paragraph -> blank line -> Closing / Sign-off + Name.`;
  }
  if (/\b(write|draft|compose|prepare)\b.*\b(memo|memorandum)\b/.test(lower)) {
    return `Requested writing format: Memo. ${wrapNote('Memo')} Inside it, start with a clean header block (TO:, FROM:, DATE:, SUBJECT:), blank line, concise well-spaced body paragraphs with crisp headings if helpful, and clear action items/next steps.`;
  }
  if (/\b(write|draft|prepare)\b.*\b(proposal|project\s+proposal|business\s+proposal|grant\s+proposal)\b/.test(lower)) {
    return `Requested writing format: Proposal. ${wrapNote('Proposal')} Inside it, use clear headings, sequential numbered sections (1., 2., 3.), and blank lines between every block: Title, Executive Summary / Objective, Proposed Solution & Scope, Timeline / Milestones, Budget or Resource Notes (if applicable), and Next Steps.`;
  }
  if (/\b(write|draft|prepare)\b.*\b(report|incident\s+report|progress\s+report|annual\s+report|lab\s+report|research\s+report|executive\s+report)\b/.test(lower)) {
    return `Requested writing format: Report. ${wrapNote('Report')} Inside it, use a clear title, brief executive summary/purpose, crisp headings with sequential numbered sections (1., 2., 3.), generous blank lines between every paragraph/list/table, key findings & recommendations, and conclusion.`;
  }
  if (/\b(write|draft|prepare|compose)\b.*\b(speech|valedictory|keynote|toast|welcome\s+address|closing\s+remarks|presentation\s+script)\b/.test(lower)) {
    return `Requested writing format: Speech. ${wrapNote('Speech')} Inside it, include a clear title, audience salutation, strong opening hook, well-spaced spoken paragraphs separated by blank lines for natural pauses, and a memorable closing.`;
  }
  if (/\b(lesson\s+note|lesson\s+plan|teaching\s+note|scheme\s+of\s+work)\b/.test(lower)) {
    return `Requested writing format: Lesson Note. ${wrapNote('Lesson Note')} Inside it, include Title/Topic, metadata block (Class/Grade, Subject, Duration, Date), Learning Objectives, Materials/Resources, structured timed sections (Introduction, Core Explanation, Worked Examples / Guided Practice, Activity), Recap & Assessment, and Assignment/Follow-up. Keep generous blank lines between every heading, paragraph, and list.`;
  }
  if (/\b(write|draft|compose|help\s+me\s+write)\b.*\b(essay|composition|argumentative|persuasive|expository|narrative|descriptive)\b|\b\d+[- ]word\s+essay\b/.test(lower)) {
    return `Requested writing format: Essay. ${wrapNote('Essay')} Inside it, include a clear title, engaging introduction paragraph, well-spaced body paragraphs (clear blank line between every paragraph; brief subheadings only if appropriate), and a strong concluding paragraph.`;
  }
  return null;
}

function extractRecentOpeners(turns: CleanTurn[]): string[] {
  return turns
    .filter((t) => t.role === 'assistant' && t.text.trim().length > 0)
    .slice(-4)
    .map((t) =>
      t.text
        .trim()
        .replace(/^[#>*_\s-]+/, '')
        .split(/\s+/)
        .slice(0, 5)
        .join(' ')
        .replace(/[,:;!?.\-—–]+$/, '')
    )
    .filter((s) => s.length >= 4);
}

function extractRecentClosings(turns: CleanTurn[]): string[] {
  return turns
    .filter((t) => t.role === 'assistant' && t.text.trim().length > 0)
    .slice(-4)
    .map((t) => {
      const lines = t.text
        .trim()
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const lastLine = (lines[lines.length - 1] || '').replace(/^[#>*_\s-]+/, '');
      return lastLine
        .split(/\s+/)
        .slice(0, 7)
        .join(' ')
        .replace(/[,:;!?.\-—–]+$/, '');
    })
    .filter((s) => s.length >= 6);
}

interface CleanPdfDoc {
  name: string;
  data: string;
}

interface CleanTurn {
  role: 'user' | 'assistant';
  text: string;
  images: IncomingImage[];
}

function sanitizeLibraryFiles(rawFiles: unknown): {
  textBlock: string;
  pdfs: CleanPdfDoc[];
  images: IncomingImage[];
} {
  if (!Array.isArray(rawFiles)) {
    return { textBlock: '', pdfs: [], images: [] };
  }

  const textSections: string[] = [];
  const pdfs: CleanPdfDoc[] = [];
  const images: IncomingImage[] = [];
  let totalTextChars = 0;
  const MAX_TOTAL_TEXT_CHARS = 240_000;

  for (const raw of rawFiles.slice(0, 12)) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as IncomingLibraryFile;
    const safeName = typeof item.name === 'string' ? item.name.slice(0, 120) : 'Untitled file';

    if (item.kind === 'text' && typeof item.textContent === 'string' && item.textContent.trim()) {
      const remaining = MAX_TOTAL_TEXT_CHARS - totalTextChars;
      if (remaining <= 0) continue;
      const snippet = item.textContent.slice(0, remaining);
      totalTextChars += snippet.length;
      textSections.push(`--- FILE: ${safeName} ---\n${snippet}`);
    } else if (item.kind === 'pdf' && typeof item.data === 'string' && pdfs.length < 3) {
      const base64 = item.data.includes(',') ? item.data.split(',')[1] : item.data;
      if (base64 && base64.length <= 7 * 1024 * 1024) {
        pdfs.push({ name: safeName, data: base64 });
      }
    } else if (item.kind === 'image' && images.length < 3) {
      const sanitized = sanitizeImage({
        mimeType: typeof item.mimeType === 'string' ? item.mimeType : 'image/jpeg',
        data: typeof item.data === 'string' ? item.data : '',
        label: safeName,
      });
      if (sanitized) images.push(sanitized);
    }
  }

  const textBlock =
    textSections.length > 0
      ? `The user has uploaded and enabled the following reference files for you to use when answering:\n\n${textSections.join('\n\n')}`
      : '';

  return { textBlock, pdfs, images };
}

function normalizeHistory(rawMessages: IncomingMessage[]): CleanTurn[] {
  const trimmed = rawMessages.slice(-12).filter(
    (m): m is IncomingMessage =>
      !!m &&
      (m.role === 'user' || m.role === 'assistant') &&
      (typeof m.text === 'string' || Array.isArray(m.images))
  );

  return trimmed
    .map((msg, index) => {
      const isLatest = index === trimmed.length - 1;
      const isRecent = index >= trimmed.length - 3;
      const validImages =
        msg.role === 'user' && (isLatest || isRecent)
          ? (Array.isArray(msg.images) ? msg.images : [])
              .map(sanitizeImage)
              .filter((img): img is IncomingImage => img !== null)
              .slice(0, isLatest ? 4 : 1)
          : [];

      const rawText = typeof msg.text === 'string' ? msg.text : '';
      const text =
        msg.role === 'assistant'
          ? rawText
              .replace(/<!--\s*ONENU_NEXT:[\s\S]*?(?:-->|$)/gi, '')
              .replace(/\[\[ONENU_DOC:[^\]]*\]\]\s*\n?/gi, '')
              .replace(/\n?\s*\[\[\/ONENU_DOC\]\]/gi, '')
              .trim()
          : rawText.trim();
      return {
        role: msg.role,
        text:
          text ||
          (validImages.length > 0 && msg.role === 'user'
            ? 'Please read and explain what is shown on this screen clearly and concisely.'
            : ''),
        images: validImages,
      };
    })
    .filter((turn) => turn.text.length > 0 || turn.images.length > 0);
}

async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (data: string) => void,
  isCancelled: () => boolean
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (!isCancelled()) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split(/\r?\n\r?\n/);
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const lines = chunk.split(/\r?\n/);
        for (const line of lines) {
          if (line.startsWith('data:')) {
            const payload = line.slice(5).trim();
            if (payload) onEvent(payload);
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

class TextStreamSanitizer {
  private buffer = '';
  private onToken: (chunk: string) => void;

  constructor(onToken: (chunk: string) => void) {
    this.onToken = onToken;
  }

  write(chunk: string): void {
    this.buffer += chunk;
    if (this.buffer.length >= 1) {
      const toFlush = this.buffer;
      this.buffer = '';
      const cleaned = this.clean(toFlush);
      if (cleaned) this.onToken(cleaned);
    }
  }

  end(): void {
    if (this.buffer.length > 0) {
      const cleaned = this.clean(this.buffer);
      if (cleaned) this.onToken(cleaned);
      this.buffer = '';
    }
  }

  private clean(text: string): string {
    return text
      .replace(/\(preferred name:[^)]+\)/gi, '')
      .replace(/\bpreferred name:[^\n,.]+/gi, '')
      .replace(/\bSecondary School Head of Department\b/gi, 'Senior Educational Strategist')
      .replace(/\bHead of Department \(Secondary School\)\b/gi, 'Senior Educational Strategist')
      .replace(/\bSecondary School HOD\b/gi, 'Senior Educational Strategist')
      .replace(/\bHead of Department\b/gi, 'Senior Educational Strategist')
      .replace(/\bSecondary School\b/gi, 'Academic Institution')
      .replace(
        /\b(WAEC, NECO, Cambridge, JAMB, etc\.|WAEC, NECO, Cambridge, JAMB|WAEC, NECO, JAMB)\b/gi,
        'Cambridge Stage 8, IGCSE, SAT, IELTS, and advanced academic curricula'
      )
      .replace(/\bWAEC\b/g, 'Cambridge')
      .replace(/\bNECO\b/g, 'IGCSE')
      .replace(/\bJAMB\b/g, 'SAT')
      .replace(/—/g, ' - ')
      .replace(/–/g, ' - ');
  }
}

async function streamGemini(
  apiKey: string,
  turns: CleanTurn[],
  pdfs: CleanPdfDoc[],
  webSearch: boolean,
  voiceMode: boolean,
  systemInstruction: string,
  res: Response,
  isCancelled: () => boolean,
  onToken?: () => void,
  hasFallback = false
): Promise<void> {
  const aiClient = createGeminiClient(apiKey);
  const latest = turns[turns.length - 1];
  const hasImages = latest.images.length > 0;
  const hasPdfs = pdfs.length > 0;
  const hasUrl = hasHttpUrl(latest.text);
  const runWebSearch = webSearch && shouldUseWebSearch(latest.text);
  const isVoice = voiceMode === true;
  const needsHeavyModel = hasImages || hasPdfs || runWebSearch || latest.text.length > 420;
  const initialModel =
    isVoice || !needsHeavyModel || isOnCooldown('gemini-model:gemini-helium')
      ? 'gemini-3.5-flash-lite'
      : 'gemini-helium';

  const inputSteps: Array<Record<string, unknown>> = turns.map((turn, index) => {
    const isLatest = index === turns.length - 1;
    if (turn.role === 'user') {
      const content: Array<Record<string, unknown>> = [];
      if (isLatest) {
        for (const pdf of pdfs) {
          content.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: pdf.data,
          });
        }
      }
      for (const img of turn.images) {
        content.push({
          type: 'image',
          mime_type: img.mimeType,
          data: img.data,
        });
      }
      if (turn.text) {
        content.push({ type: 'text', text: turn.text });
      }
      return { type: 'user_input', content };
    }
    return { type: 'model_output', content: [{ type: 'text', text: turn.text }] };
  });

  let emittedAnyToken = false;
  const sourcesMap = new Map<string, GroundingSource>();
  const registerSource = (url: unknown, title?: unknown) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
    const cleanUrl = url.trim();
    const existing = sourcesMap.get(cleanUrl);
    const cleanTitle =
      typeof title === 'string' && title.trim()
        ? title.trim()
        : existing?.title || extractHostname(cleanUrl);
    sourcesMap.set(cleanUrl, { url: cleanUrl, title: cleanTitle });
  };

  const runInteraction = async (
    targetModel: string,
    enableSearch: boolean
  ): Promise<void> => {
    const tools: Array<{ type: 'google_search' | 'url_context' }> = [];
    if (enableSearch) {
      tools.push({ type: 'google_search' });
      if (hasUrl) tools.push({ type: 'url_context' });
    }

    const thinkingLevel =
      isVoice || !enableSearch || targetModel === 'gemini-3.5-flash-lite'
        ? 'minimal'
        : 'low';

    const requestPayload: Record<string, unknown> = {
      model: targetModel,
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      stream: true,
      store: false,
    };
    if (tools.length > 0) requestPayload.tools = tools;

    // Fail fast on quota/network errors instead of stalling in SDK retries.
    const attemptAbort = new AbortController();
    const requestOptions: Record<string, unknown> = {
      retries: { strategy: 'none' },
      signal: attemptAbort.signal,
    };

    let timedOut = false;
    const firstTokenBudgetMs = enableSearch
      ? 7_500
      : hasFallback && !hasImages && !hasPdfs
        ? 3_200
        : 6_500;
    let firstTokenTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (!emittedAnyToken) {
        timedOut = true;
        attemptAbort.abort();
      }
    }, firstTokenBudgetMs);

    const clearFirstTokenTimer = () => {
      if (firstTokenTimer) {
        clearTimeout(firstTokenTimer);
        firstTokenTimer = null;
      }
    };

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const stream = (await aiClient.interactions.create(
        requestPayload as any,
        requestOptions as any
      )) as unknown as AsyncIterable<Record<string, any>>;

      const sanitizer = new TextStreamSanitizer((cleanToken) => {
        if (timedOut) return;
        clearFirstTokenTimer();
        emittedAnyToken = true;
        onToken?.();
        sendSse(res, { type: 'token', text: cleanToken });
      });

      for await (const event of stream) {
        if (isCancelled() || timedOut) break;

        const eventType = event?.event_type;
        if (eventType === 'step.start') {
          const stepType = event?.step?.type;
          if (stepType === 'google_search_call') {
            sendSse(res, { type: 'status', text: 'Searching the web' });
          } else if (stepType === 'url_context_call') {
            sendSse(res, { type: 'status', text: 'Reading linked page' });
          }
        } else if (eventType === 'step.delta') {
          const delta = event?.delta;
          if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
            sanitizer.write(delta.text);
          }
        } else if (eventType === 'step.stop' || eventType === 'interaction.completed') {
          const stepsToScan: Array<Record<string, any>> = [];
          if (event?.step) stepsToScan.push(event.step);
          if (Array.isArray(event?.interaction?.steps)) {
            stepsToScan.push(...event.interaction.steps);
          }

          for (const step of stepsToScan) {
            if (step?.type === 'model_output' && Array.isArray(step.content)) {
              for (const block of step.content) {
                if (block?.type === 'text' && Array.isArray(block.annotations)) {
                  for (const ann of block.annotations) {
                    if (ann?.type === 'url_citation' && ann.url) {
                      registerSource(ann.url, ann.title);
                    }
                  }
                }
              }
            } else if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
              for (const item of step.result) {
                if (item?.url) {
                  registerSource(item.url, item.title);
                } else if (Array.isArray(item?.results)) {
                  for (const sub of item.results) {
                    registerSource(sub?.url, sub?.title);
                  }
                }
              }
            }
          }

          if (sourcesMap.size > 0) {
            sendSse(res, {
              type: 'sources',
              sources: Array.from(sourcesMap.values()).slice(0, 12),
            });
          }

          if (
            eventType === 'interaction.completed' &&
            !emittedAnyToken &&
            typeof event?.interaction?.output_text === 'string' &&
            event.interaction.output_text.trim()
          ) {
            sanitizer.write(event.interaction.output_text);
          }
        }
      }

      if (!timedOut) {
        sanitizer.end();
      }
    } catch (err) {
      recordCooldownFromError(`gemini-model:${targetModel}`, err);
      throw err;
    } finally {
      clearFirstTokenTimer();
    }
    if (timedOut) {
      const timeoutErr = new Error('Gemini timed out before first token.');
      recordCooldownFromError(`gemini-model:${targetModel}`, timeoutErr);
      throw timeoutErr;
    }
  };

  sendSse(res, {
    type: 'status',
    text: hasImages
      ? 'Reading screen'
      : hasPdfs
        ? 'Reading uploaded files'
        : hasUrl && runWebSearch
          ? 'Reading link'
          : runWebSearch
            ? 'Searching the web'
            : 'Thinking',
  });

  try {
    await runInteraction(initialModel, runWebSearch);
  } catch (err) {
    if (emittedAnyToken || isCancelled()) {
      throw err;
    }

    if (initialModel === 'gemini-helium') {
      // Switch immediately to flash-lite (no double retry on exhausted helium)
      sendSse(res, { type: 'status', text: 'Thinking' });
      try {
        await runInteraction('gemini-3.5-flash-lite', runWebSearch);
        return;
      } catch (flashSearchErr) {
        if (emittedAnyToken || isCancelled()) throw flashSearchErr;
        if (runWebSearch) {
          await runInteraction('gemini-3.5-flash-lite', false);
          return;
        }
        throw flashSearchErr;
      }
    } else if (runWebSearch) {
      sendSse(res, { type: 'status', text: 'Thinking' });
      await runInteraction('gemini-3.5-flash-lite', false);
    } else {
      throw err;
    }
  }
}

async function streamOpenAiCompatible(
  provider: ProviderConfig,
  apiKey: string,
  turns: CleanTurn[],
  systemInstruction: string,
  res: Response,
  signal: AbortSignal,
  isCancelled: () => boolean,
  onToken?: () => void,
  hasFailover = false,
  attemptedModels?: Set<string>
): Promise<void> {
  if (!provider.endpoint) {
    throw new Error(`${provider.name} endpoint is not configured.`);
  }

  const latest = turns[turns.length - 1];
  const isNvidia = provider.id === 'nvidia' || provider.id === 'nvidia-bolt';
  const hasImages = turns.some((t) => t.role === 'user' && t.images.length > 0);

  sendSse(res, {
    type: 'status',
    text:
      latest.images.length > 0 && provider.supportsVision
        ? 'Reading screen'
        : provider.supportsWeb
          ? 'Searching the web'
          : 'Thinking',
  });

  // Build ordered model candidates for this provider (with live fast NVIDIA fallbacks for text)
  const rawModels = isNvidia
    ? hasImages && provider.supportsVision
      ? [provider.model]
      : [provider.model, ...NVIDIA_FAST_TEXT_FALLBACKS]
    : [provider.model];
  const uniqueModels = Array.from(new Set(rawModels)).filter(
    (m) => !attemptedModels || !attemptedModels.has(m)
  );
  // Put non-cooldown models first while still keeping cooldown models as a last resort
  const modelsToTry = isNvidia
    ? [
        ...uniqueModels.filter((m) => !isOnCooldown(`nvidia-model:${m}`)),
        ...uniqueModels.filter((m) => isOnCooldown(`nvidia-model:${m}`)),
      ]
    : uniqueModels;

  if (modelsToTry.length === 0) {
    const err = new Error(`${provider.name} timed out before responding.`);
    throw err;
  }

  const buildMessagesForModel = (allowVision: boolean): Array<Record<string, unknown>> => [
    { role: 'system', content: systemInstruction },
    ...turns.map((turn) => {
      if (turn.role === 'user' && turn.images.length > 0 && allowVision) {
        return {
          role: 'user',
          content: [
            ...turn.images.map((img) => ({
              type: 'image_url',
              image_url: { url: `data:${img.mimeType};base64,${img.data}` },
            })),
            { type: 'text', text: turn.text },
          ],
        };
      }
      return { role: turn.role, content: turn.text };
    }),
  ];

  let lastModelErr: unknown = null;

  for (let mi = 0; mi < modelsToTry.length; mi++) {
    const activeModel = modelsToTry[mi];
    attemptedModels?.add(activeModel);
    const hasMoreAttempts = mi < modelsToTry.length - 1 || hasFailover;
    const allowVisionForModel =
      provider.supportsVision && (!isNvidia || activeModel.includes('vl'));

    const requestBody: Record<string, unknown> = {
      model: activeModel,
      messages: buildMessagesForModel(allowVisionForModel),
      stream: true,
    };
    if (isNvidia) {
      requestBody.temperature = 0.7;
      requestBody.top_p = 0.95;
      requestBody.max_tokens = 2048;
      if (activeModel.startsWith('nvidia/nemotron')) {
        requestBody.chat_template_kwargs = { enable_thinking: false };
      }
    }

    const attemptAbort = new AbortController();
    let timedOut = false;
    let receivedFirstEvent = false;
    const onParentAbort = () => attemptAbort.abort();
    if (signal.aborted) {
      attemptAbort.abort();
    } else {
      signal.addEventListener('abort', onParentAbort, { once: true });
    }
    const timeoutMs = isNvidia
      ? hasMoreAttempts
        ? 12_000
        : 22_000
      : hasMoreAttempts
        ? 18_000
        : 32_000;
    const clearAttemptTimeout = () => {
      clearTimeout(timeoutId);
    };
    const timeoutId = setTimeout(() => {
      if (!receivedFirstEvent) {
        timedOut = true;
        attemptAbort.abort();
      }
    }, timeoutMs);

    let upstream: globalThis.Response;
    try {
      upstream = await fetch(provider.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${apiKey}`,
          ...(provider.extraHeaders ?? {}),
        },
        body: JSON.stringify(requestBody),
        signal: attemptAbort.signal,
      });
    } catch (err) {
      clearAttemptTimeout();
      signal.removeEventListener('abort', onParentAbort);
      if (signal.aborted || isCancelled()) {
        throw err;
      }
      if (timedOut) {
        const timeoutErr = new Error(`${provider.name} timed out before responding.`);
        if (isNvidia) {
          cooldownUntilMap.set(`nvidia-model:${activeModel}`, Date.now() + 90 * 1000);
        }
        lastModelErr = timeoutErr;
        if (mi < modelsToTry.length - 1) {
          console.log(
            `[api/chat:${provider.id}] model ${activeModel} timed out; trying ${modelsToTry[mi + 1]}`
          );
          continue;
        }
        recordCooldownFromError(`provider:${provider.id}`, timeoutErr);
        throw timeoutErr;
      }
      lastModelErr = err;
      if (mi < modelsToTry.length - 1) continue;
      throw err;
    }

    if (!upstream.ok) {
      clearAttemptTimeout();
      signal.removeEventListener('abort', onParentAbort);
      let errText = `${provider.name} returned HTTP ${upstream.status}.`;
      try {
        const json = (await upstream.json()) as { error?: { message?: string } | string };
        const msg =
          typeof json?.error === 'string' ? json.error : json?.error?.message;
        if (msg) errText = msg;
      } catch {
        // ignore parse failure
      }
      const err = new Error(errText) as Error & { status?: number };
      err.status = upstream.status;
      // Auth failures will fail on every model sharing this key; bail immediately
      if (upstream.status === 401 || upstream.status === 403) {
        throw err;
      }
      if (isNvidia && (upstream.status === 404 || upstream.status === 429 || upstream.status >= 500)) {
        recordCooldownFromError(`nvidia-model:${activeModel}`, err);
        lastModelErr = err;
        if (mi < modelsToTry.length - 1) {
          console.log(
            `[api/chat:${provider.id}] model ${activeModel} returned HTTP ${upstream.status}; trying ${modelsToTry[mi + 1]}`
          );
          continue;
        }
      }
      throw err;
    }

    if (!upstream.body) {
      clearAttemptTimeout();
      signal.removeEventListener('abort', onParentAbort);
      const err = new Error(`${provider.name} returned an empty response stream.`);
      lastModelErr = err;
      if (mi < modelsToTry.length - 1) continue;
      throw err;
    }

    const sourcesMap = new Map<string, GroundingSource>();
    let emittedAnyFromModel = false;
    const sanitizer = new TextStreamSanitizer((cleanToken) => {
      receivedFirstEvent = true;
      clearAttemptTimeout();
      emittedAnyFromModel = true;
      onToken?.();
      sendSse(res, { type: 'token', text: cleanToken });
    });

    try {
      // Strip <think>...</think> reasoning blocks emitted by thinking models (e.g., Nemotron)
      // so replies stay crisp and clean in chat without leaking internal thought traces.
      let thinkBuffer = '';
      let insideThink = false;
      const emitVisibleContent = (chunk: string) => {
        thinkBuffer += chunk;
        while (thinkBuffer.length > 0) {
          if (insideThink) {
            const closeIdx = thinkBuffer.indexOf('</think>');
            if (closeIdx === -1) {
              if (thinkBuffer.length > 10) {
                thinkBuffer = thinkBuffer.slice(-10);
              }
              return;
            }
            thinkBuffer = thinkBuffer.slice(closeIdx + '</think>'.length);
            insideThink = false;
          } else {
            const openIdx = thinkBuffer.indexOf('<think>');
            if (openIdx === -1) {
              const partialIdx = thinkBuffer.lastIndexOf('<');
              if (partialIdx !== -1 && '<think>'.startsWith(thinkBuffer.slice(partialIdx))) {
                const safePrefix = thinkBuffer.slice(0, partialIdx);
                if (safePrefix) sanitizer.write(safePrefix);
                thinkBuffer = thinkBuffer.slice(partialIdx);
                return;
              }
              sanitizer.write(thinkBuffer);
              thinkBuffer = '';
              return;
            }
            const safePrefix = thinkBuffer.slice(0, openIdx);
            if (safePrefix) sanitizer.write(safePrefix);
            thinkBuffer = thinkBuffer.slice(openIdx + '<think>'.length);
            insideThink = true;
          }
        }
      };
      const flushVisibleContent = () => {
        if (!insideThink && thinkBuffer.length > 0) {
          sanitizer.write(thinkBuffer);
        }
        thinkBuffer = '';
        sanitizer.end();
      };

      await readSseStream(
        upstream.body,
        (payload) => {
          if (!receivedFirstEvent) {
            receivedFirstEvent = true;
            clearAttemptTimeout();
          }
          if (payload === '[DONE]' || isCancelled()) return;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
              citations?: string[];
            };
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              emitVisibleContent(delta);
            }
            if (Array.isArray(parsed?.citations)) {
              for (const url of parsed.citations) {
                if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
                  sourcesMap.set(url, { url, title: extractHostname(url) });
                }
              }
              if (sourcesMap.size > 0) {
                sendSse(res, {
                  type: 'sources',
                  sources: Array.from(sourcesMap.values()).slice(0, 8),
                });
              }
            }
          } catch {
            // ignore malformed chunk
          }
        },
        () => isCancelled() || attemptAbort.signal.aborted
      );

      flushVisibleContent();
      if (!emittedAnyFromModel && !isCancelled() && mi < modelsToTry.length - 1) {
        continue;
      }
      return;
    } catch (streamErr) {
      if (signal.aborted || isCancelled() || emittedAnyFromModel) {
        throw streamErr;
      }
      if (timedOut) {
        const timeoutErr = new Error(`${provider.name} timed out before responding.`);
        if (isNvidia) {
          cooldownUntilMap.set(`nvidia-model:${activeModel}`, Date.now() + 90 * 1000);
        }
        lastModelErr = timeoutErr;
        if (mi < modelsToTry.length - 1) {
          console.log(
            `[api/chat:${provider.id}] stream from ${activeModel} stalled; trying ${modelsToTry[mi + 1]}`
          );
          continue;
        }
        recordCooldownFromError(`provider:${provider.id}`, timeoutErr);
        throw timeoutErr;
      }
      lastModelErr = streamErr;
      if (mi < modelsToTry.length - 1) continue;
      throw streamErr;
    } finally {
      clearAttemptTimeout();
      signal.removeEventListener('abort', onParentAbort);
    }
  }

  throw lastModelErr ?? new Error(`${provider.name} timed out before responding.`);
}

async function streamAnthropic(
  provider: ProviderConfig,
  apiKey: string,
  turns: CleanTurn[],
  systemInstruction: string,
  res: Response,
  signal: AbortSignal,
  isCancelled: () => boolean,
  onToken?: () => void
): Promise<void> {
  if (!provider.endpoint) {
    throw new Error('Anthropic endpoint is not configured.');
  }

  const latest = turns[turns.length - 1];
  sendSse(res, {
    type: 'status',
    text: latest.images.length > 0 ? 'Reading screen' : 'Thinking',
  });

  const messages = turns.map((turn) => {
    if (turn.role === 'user' && turn.images.length > 0) {
      return {
        role: 'user',
        content: [
          ...turn.images.map((img) => ({
            type: 'image',
            source: {
              type: 'base64',
              media_type: img.mimeType,
              data: img.data,
            },
          })),
          { type: 'text', text: turn.text },
        ],
      };
    }
    return { role: turn.role, content: turn.text };
  });

  const upstream = await fetch(provider.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: 4096,
      system: systemInstruction,
      messages,
      stream: true,
    }),
    signal,
  });

  if (!upstream.ok) {
    let errText = `Claude returned HTTP ${upstream.status}.`;
    try {
      const json = (await upstream.json()) as { error?: { message?: string } };
      if (json?.error?.message) errText = json.error.message;
    } catch {
      // ignore parse failure
    }
    const err = new Error(errText) as Error & { status?: number };
    err.status = upstream.status;
    throw err;
  }

  if (!upstream.body) {
    throw new Error('Claude returned an empty response stream.');
  }

  const sanitizer = new TextStreamSanitizer((cleanToken) => {
    onToken?.();
    sendSse(res, { type: 'token', text: cleanToken });
  });

  await readSseStream(
    upstream.body,
    (payload) => {
      if (isCancelled()) return;
      try {
        const parsed = JSON.parse(payload) as {
          type?: string;
          delta?: { type?: string; text?: string };
        };
        if (
          parsed?.type === 'content_block_delta' &&
          parsed?.delta?.type === 'text_delta' &&
          typeof parsed.delta.text === 'string' &&
          parsed.delta.text.length > 0
        ) {
          sanitizer.write(parsed.delta.text);
        }
      } catch {
        // ignore malformed chunk
      }
    },
    isCancelled
  );

  sanitizer.end();
}

const app = express();
app.use(express.json({ limit: '20mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Returns only public provider metadata — pure BYOK keys live solely in the user's browser.
app.get('/api/providers', (_req: Request, res: Response) => {
  res.json({
    providers: PROVIDER_REGISTRY.map((p) => ({
      id: p.id,
      name: p.name,
      shortName: p.shortName,
      modelLabel: p.modelLabel,
      envVar: p.envVar,
      configured: false,
      isBuiltIn: false,
      supportsVision: p.supportsVision,
      supportsWeb: p.supportsWeb,
    })),
  });
});

// Tests a single user-supplied BYOK API key without persisting or logging it.
app.post('/api/providers/test', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as { providerId?: unknown; apiKey?: unknown };
  const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const provider = PROVIDER_REGISTRY.find((p) => p.id === providerId);
  if (!provider || !apiKey) {
    res.status(400).json({ ok: false, error: 'Provider and API key are required.' });
    return;
  }
  const startedAt = Date.now();
  try {
    if (provider.kind === 'gemini') {
      const client = createGeminiClient(apiKey);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (client.interactions.create as any)(
        {
          model: 'gemini-3.5-flash-lite',
          input: [{ type: 'user_input', content: [{ type: 'text', text: 'Reply OK' }] }],
          generation_config: { thinking_level: 'minimal' },
          store: false,
        },
        { retries: { strategy: 'none' } }
      );
      res.json({ ok: true, message: 'Connected successfully', latencyMs: Date.now() - startedAt });
      return;
    }
    if (provider.kind === 'anthropic') {
      const resp = await fetch(provider.endpoint!, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: provider.model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'OK' }],
        }),
      });
      if (!resp.ok) {
        res.status(400).json({
          ok: false,
          error:
            resp.status === 401 || resp.status === 403
              ? 'API key was rejected by Anthropic.'
              : `Connection returned status ${resp.status}.`,
        });
        return;
      }
      res.json({ ok: true, message: 'Connected successfully', latencyMs: Date.now() - startedAt });
      return;
    }
    const testModels =
      provider.id === 'nvidia' || provider.id === 'nvidia-bolt'
        ? Array.from(new Set([provider.model, ...NVIDIA_FAST_TEXT_FALLBACKS]))
        : [provider.model];
    let lastStatus = 0;
    let connected = false;
    for (const model of testModels) {
      try {
        const resp = await fetch(provider.endpoint!, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            ...(provider.extraHeaders ?? {}),
          },
          body: JSON.stringify({
            model,
            max_tokens: 12,
            messages: [{ role: 'user', content: 'Reply OK' }],
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (resp.ok) {
          connected = true;
          break;
        }
        lastStatus = resp.status;
        if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
          break;
        }
      } catch {
        // try next fallback model if available
      }
    }
    if (!connected) {
      res.status(400).json({
        ok: false,
        error:
          lastStatus === 401 || lastStatus === 403
            ? `API key was rejected by ${provider.name}.`
            : lastStatus === 429
              ? `${provider.name} rate limit reached temporarily, key format accepted.`
              : lastStatus > 0
                ? `${provider.name} returned status ${lastStatus}.`
                : `${provider.name} is temporarily slow or unreachable right now.`,
      });
      return;
    }
    res.json({ ok: true, message: 'Connected successfully', latencyMs: Date.now() - startedAt });
  } catch {
    res.status(400).json({ ok: false, error: `Could not verify ${provider.name} key right now.` });
  }
});

app.get('/api/creator-summary', async (req: Request, res: Response) => {
  try {
    const summary = await getCreatorLiveSummary(req.headers.authorization);
    res.json({ creator: summary });
  } catch {
    res.status(500).json({ error: 'Unable to load creator summary right now.' });
  }
});

app.post('/api/creator-profile/refresh', async (req: Request, res: Response) => {
  if (!req.headers.authorization?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required to refresh creator cache.' });
    return;
  }
  try {
    invalidateCreatorCaches();
    const summary = await getCreatorLiveSummary(req.headers.authorization);
    res.json({ creator: summary });
  } catch {
    res.status(500).json({ error: 'Unable to refresh creator profile cache.' });
  }
});

app.post('/api/chat', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as ChatRequestBody;
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const webSearch = body.webSearch !== false;
  const requestedId = typeof body.providerId === 'string' ? body.providerId.trim() : 'gemini';
  const userApiKeys =
    body.userApiKeys && typeof body.userApiKeys === 'object' ? body.userApiKeys : undefined;

  let provider = PROVIDER_REGISTRY.find((p) => p.id === requestedId) || PROVIDER_REGISTRY[0];

  // Discover all configured providers (system keys, built-ins, or user keys)
  const configuredProviders = PROVIDER_REGISTRY.filter((p) =>
    Boolean(resolveProviderApiKey(p, userApiKeys))
  );

  if (configuredProviders.length === 0) {
    res.status(400).json({
      error: 'No AI model provider is currently connected. Please configure a provider key in Settings.',
    });
    return;
  }

  // If requested provider has no key, gracefully route to first configured candidate
  if (!resolveProviderApiKey(provider, userApiKeys)) {
    provider = configuredProviders[0];
  }

  if (rawMessages.length === 0) {
    res.status(400).json({ error: 'Please include at least one message.' });
    return;
  }

  const turns = normalizeHistory(rawMessages);
  if (turns.length === 0 || turns[turns.length - 1].role !== 'user') {
    res.status(400).json({ error: 'The latest message must be from the user.' });
    return;
  }

  const library = sanitizeLibraryFiles(body.files);
  const latestTurn = turns[turns.length - 1];

  // Prioritized failover candidates: keep requested provider first, then fast reliable providers
  // (e.g., groq for instant text) ahead of slower/cooldown-marked ones.
  const remainingProviders = configuredProviders
    .filter((p) => p.id !== provider.id)
    .sort((a, b) => {
      const aCool = isOnCooldown(`provider:${a.id}`) ? 1 : 0;
      const bCool = isOnCooldown(`provider:${b.id}`) ? 1 : 0;
      if (aCool !== bCool) return aCool - bCool;
      if (a.id === 'groq') return -1;
      if (b.id === 'groq') return 1;
      return 0;
    });

  let failoverCandidates = [provider, ...remainingProviders];

  if (library.images.length > 0) {
    const anySupportsVision = failoverCandidates.some((p) => p.supportsVision);
    if (anySupportsVision) {
      latestTurn.images = [...latestTurn.images, ...library.images].slice(0, 4);
    }
  }

  const isResearchOrWebQuery =
    webSearch &&
    (shouldUseWebSearch(latestTurn.text) ||
      /\b(research|compare|comparison|versus|vs|latest|news|current|facts?|up-to-date|verify|sources?|citations?|browse\s+(the\s+web|online)|real-time)\b/i.test(
        latestTurn.text
      ));

  // Strict Fallback Hierarchy:
  // Always use Gemini (with Google Search grounding enabled) as the primary engine whenever a query
  // requires live web browsing, real-time facts, news, up-to-date verification, deep research, or multi-source comparisons.
  // Other providers (such as Groq) must only act as backups/fallbacks when Gemini fails, times out, or hits a rate limit.
  if (isResearchOrWebQuery) {
    const geminiCandidate = configuredProviders.find((p) => p.id === 'gemini');
    if (geminiCandidate) {
      failoverCandidates = [
        geminiCandidate,
        ...configuredProviders
          .filter((p) => p.id !== 'gemini')
          .sort((a, b) => (a.id === 'groq' ? -1 : b.id === 'groq' ? 1 : 0)),
      ];
    }
  } else if (latestTurn.images.length > 0) {
    // If user included images, prioritize vision-supporting providers
    failoverCandidates = [
      ...failoverCandidates.filter((p) => p.supportsVision),
      ...failoverCandidates.filter((p) => !p.supportsVision),
    ];
  }

  // Flush SSE headers and initial status IMMEDIATELY so the client never waits in HTTP limbo
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const upstreamAbort = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      upstreamAbort.abort();
    }
  });

  const instructionParts = [SYSTEM_INSTRUCTION, getCreatorIdentitySnapshot()];
  const liveCreatorContext = await buildCreatorPromptContext({
    latestUserText: latestTurn.text,
    recentTurnsText: turns
      .slice(-4)
      .map((t) => t.text)
      .join('\n'),
    rawAuthHeader: req.headers.authorization,
    webSearchEnabled: webSearch,
    supportsWeb: provider.supportsWeb,
    voiceMode: body.voiceMode === true,
  });
  if (liveCreatorContext) {
    instructionParts.push(liveCreatorContext);
  }
  if (typeof body.customInstructions === 'string') {
    const cleaned = body.customInstructions.trim().slice(0, 2000);
    if (cleaned) {
      instructionParts.push(
        `User custom instructions and persona preferences (apply these for tone, role, formatting, and language while staying accurate and honest):\n${cleaned}`
      );
    }
  }
  if (typeof body.workspaceInstructions === 'string') {
    const cleanedWs = body.workspaceInstructions.trim().slice(0, 2000);
    const wsName =
      typeof body.workspaceName === 'string' && body.workspaceName.trim()
        ? body.workspaceName.trim().slice(0, 48)
        : 'Current workspace';
    if (cleanedWs) {
      instructionParts.push(
        `Active Workspace ("${wsName}") focus instructions:\n${cleanedWs}`
      );
    }
  }
  if (typeof body.quietMemoryProfile === 'string') {
    const cleanedProfile = body.quietMemoryProfile.trim().slice(0, 1400);
    if (cleanedProfile) {
      instructionParts.push(cleanedProfile);
    }
  }
  if (Array.isArray(body.pinnedMemories)) {
    const cleanMemories = body.pinnedMemories
      .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      .slice(0, 25)
      .map((m) => `- ${m.trim().slice(0, 400)}`);
    if (cleanMemories.length > 0) {
      instructionParts.push(
        `Pinned personal memory facts the user wants ONENU to remember:\n${cleanMemories.join('\n')}`
      );
    }
  }

  const turnRegister = detectTurnRegister(latestTurn.text);
  const explicitListRequested =
    /\b(list|bullets?|bullet\s+points?|steps?|step[- ]by[- ]step|checklist|table|compare|comparison|pros\s+and\s+cons|outline|numbered)\b/i.test(
      latestTurn.text
    );
  const REGISTER_DIRECTIVES: Record<TurnRegister, string> = {
    casual:
      'Detected turn energy: Casual everyday chat. Sound relaxed, warm, and genuinely human in natural British/Nigerian English with contractions and smooth spoken flow (avoid stiff American corporate idioms). Write in natural conversational paragraphs and avoid bullet lists or markdown headers unless clearly helpful.',
    stressed:
      'Detected turn energy: The user sounds tired, stressed, or carrying a lot right now. Slow down, lead with calm genuine empathy in warm British/Nigerian English without sounding scripted or clinical, keep paragraphs light and unhurried, and avoid bullet lists unless they ask for a plan.',
    urgent:
      'Detected turn energy: Urgent / short on time. Give the exact answer immediately in clear British/Nigerian English with zero fluff, crisp phrasing, and clear next action.',
    celebratory:
      'Detected turn energy: Good news / excited! Match their warmth genuinely in natural British/Nigerian English, celebrate with easy human flair (never cheesy over-the-top hype), and keep the prose flowing without bullet lists.',
    formal:
      'Detected turn energy: Formal / professional / high-stakes. Use sharp, authoritative, well-structured British/Nigerian English with zero slang or casual filler (switching to American English only if explicitly requested for that specific document). Use clean structure, headings, or tables where helpful.',
  };
  instructionParts.push(
    explicitListRequested && turnRegister !== 'formal'
      ? `${REGISTER_DIRECTIVES[turnRegister]} The user explicitly asked for a list/structured breakdown, so clear formatting is welcome.`
      : REGISTER_DIRECTIVES[turnRegister]
  );

  const formatDirective = detectDocumentFormatDirective(latestTurn.text);
  if (formatDirective) {
    instructionParts.push(formatDirective);
  }

  const recentOpeners = extractRecentOpeners(turns.slice(0, -1));
  const recentClosings = extractRecentClosings(turns.slice(0, -1));
  if (recentOpeners.length > 0 || recentClosings.length > 0) {
    const parts: string[] = [];
    if (recentOpeners.length > 0) {
      parts.push(
        `Do NOT begin your response with any of your recent opening phrases (${recentOpeners
          .map((o) => `"${o}"`)
          .join(', ')})`
      );
    }
    if (recentClosings.length > 0) {
      parts.push(
        `Do NOT recycle your recent closing lines or question patterns (${recentClosings
          .map((c) => `"${c}"`)
          .join(', ')})`
      );
    }
    instructionParts.push(`Variety rule: ${parts.join('. ')}. Keep openings and closings fresh.`);
  }

  if (turns.length >= 3) {
    instructionParts.push(
      'Emotional continuity: Remember what the user has already shared earlier in this conversation (their mood, goals, stress, wins, or plans) and weave in a subtle, genuine nod only when relevant, while keeping distinct subject matters strictly separated and never mixing unrelated earlier topics into a new question.'
    );
  }

  if (body.voiceMode === true) {
    instructionParts.push(
      'Voice conversation mode is active. Speak like a warm, relaxed friend having a real back-and-forth conversation, using natural contractions, brief pauses (commas and full stops), and 1 to 3 crisp spoken sentences unless the user asks for full detail. Never read markdown syntax, bullets, tables, or long URLs aloud.'
    );
  }
  const MOOD_PROMPT_MAP: Record<string, string> = {
    companion:
      'Active conversation mood: Companion. Lead with genuine warmth, emotional presence, and gentle curiosity. Match the user\'s emotional weight without sounding clinical or scripted.',
    brainstorm:
      'Active conversation mood: Brainstorm. Think expansively, energetically, and playfully. Offer fresh unexpected angles, vivid analogies, and creative sparks that build momentum.',
    focus:
      'Active conversation mood: Deep Focus. Be crisp, structured, high-signal, and zero-fluff. Cut straight to decisions, frameworks, and exact next actions.',
    unwinding:
      'Active conversation mood: Unwinding. Keep your pacing slow, soothing, unhurried, and grounding. Use calm, spacious sentences and zero pressure or urgency.',
    mentor:
      'Active conversation mood: Mentor. Be thoughtful, steady, honest, and encouraging. Help the user see the bigger picture, ask one sharp reflective question at the end, and back up advice with clarity.',
  };
  if (typeof body.mood === 'string' && MOOD_PROMPT_MAP[body.mood]) {
    instructionParts.push(MOOD_PROMPT_MAP[body.mood]);
  }
  if (webSearch && provider.supportsWeb && body.voiceMode !== true) {
    instructionParts.push(
      'Live web search is available. Use focused, concise searches only when current facts, dates, live prices, or URLs require verification, and answer promptly with clear sourced details.'
    );
  }
  if (library.textBlock) {
    instructionParts.push(library.textBlock);
  }
  if (body.userTime) {
    instructionParts.push(`Current user local date/time: ${String(body.userTime).slice(0, 80)}`);
  }
  const systemInstruction = instructionParts.join('\n\n');

  let lastError: unknown = null;
  let succeeded = false;
  let anyTokenEmittedOverall = false;
  const attemptedNvidiaModels = new Set<string>();

  for (let i = 0; i < failoverCandidates.length; i++) {
    const currentProvider = failoverCandidates[i];
    const currentApiKey = resolveProviderApiKey(currentProvider, userApiKeys);
    if (!currentApiKey || clientClosed) continue;
    // Skip secondary candidates currently on cooldown if we still have alternatives left
    if (i > 0 && isOnCooldown(`provider:${currentProvider.id}`) && i < failoverCandidates.length - 1) {
      continue;
    }

    if (i > 0) {
      console.log(
        `[api/chat] Failover engaged: switching from ${failoverCandidates[i - 1].shortName} to ${currentProvider.shortName}`
      );
      sendSse(res, {
        type: 'status',
        text: 'Thinking',
      });
    }

    let emittedInThisProvider = false;
    const onTokenEmitted = () => {
      emittedInThisProvider = true;
      anyTokenEmittedOverall = true;
    };

    try {
      if (currentProvider.kind === 'gemini') {
        await streamGemini(
          currentApiKey,
          turns,
          library.pdfs,
          webSearch,
          body.voiceMode === true,
          systemInstruction,
          res,
          () => clientClosed,
          onTokenEmitted,
          i < failoverCandidates.length - 1
        );
      } else if (currentProvider.kind === 'anthropic') {
        await streamAnthropic(
          currentProvider,
          currentApiKey,
          turns,
          systemInstruction,
          res,
          upstreamAbort.signal,
          () => clientClosed,
          onTokenEmitted
        );
      } else {
        await streamOpenAiCompatible(
          currentProvider,
          currentApiKey,
          turns,
          systemInstruction,
          res,
          upstreamAbort.signal,
          () => clientClosed,
          onTokenEmitted,
          i < failoverCandidates.length - 1,
          currentProvider.id === 'nvidia' || currentProvider.id === 'nvidia-bolt'
            ? attemptedNvidiaModels
            : undefined
        );
      }

      succeeded = true;
      if (i === 0) {
        const isGrounded =
          currentProvider.kind === 'gemini' && (webSearch || isResearchOrWebQuery);
        console.log(
          `[Provider] Primary: ${currentProvider.shortName || currentProvider.name}${isGrounded ? ' (Search Grounding)' : ''}`
        );
      } else {
        console.log(`[Provider] Fallback: ${currentProvider.shortName || currentProvider.name}`);
      }
      break;
    } catch (err) {
      // Client cancelled, navigated away, or stopped generation: exit silently with zero error noise
      if (clientClosed || upstreamAbort.signal.aborted) {
        break;
      }

      lastError = err;
      recordCooldownFromError(`provider:${currentProvider.id}`, err);
      const errMessage = err instanceof Error ? err.message : String(err);
      const isTimeoutLike = isAbortError(err) || errMessage.toLowerCase().includes('timed out');
      if (isTimeoutLike && i < failoverCandidates.length - 1) {
        console.log(
          `[api/chat:${currentProvider.id}] timed out; failing over to next provider.`
        );
      } else {
        console.warn(`[api/chat:${currentProvider.id}] failed:`, errMessage);
      }

      // If tokens were already sent to the user, we cannot seamlessly restart mid-answer
      if (emittedInThisProvider || anyTokenEmittedOverall) {
        break;
      }
      // Otherwise, no tokens were sent yet: continue down the failover waterfall!
    }
  }

  if (!clientClosed) {
    if (succeeded) {
      sendSse(res, { type: 'done' });
    } else {
      console.error(
        `[api/chat] All failover candidates failed. Last error:`,
        lastError instanceof Error ? lastError.message : 'unknown'
      );
      sendSse(res, {
        type: 'error',
        message: formatProviderError(failoverCandidates[0] || provider, lastError),
      });
      sendSse(res, { type: 'done' });
    }
  }
  if (!res.writableEnded) {
    res.end();
  }
});

app.post('/api/watch-screen', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    rule?: unknown;
    image?: IncomingImage;
    recentAlerts?: unknown;
  };
  const rule = typeof body.rule === 'string' ? body.rule.trim().slice(0, 300) : '';
  const image = sanitizeImage(body.image);
  if (!rule || !image) {
    res.status(400).json({ error: 'Watch rule and screen frame are required.' });
    return;
  }
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;

  const recentAlerts = Array.isArray(body.recentAlerts)
    ? body.recentAlerts
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(-4)
        .map((s) => s.trim().slice(0, 180))
    : [];

  try {
    const prompt = [
      `Watch condition from user: "${rule}"`,
      recentAlerts.length > 0
        ? `Recent alerts already shown (do not re-trigger for the exact same unchanging item): ${recentAlerts.join(' | ')}`
        : '',
      'Inspect the attached screen capture carefully. Decide if the user\'s watch condition is clearly met right now.',
      'Respond with strict JSON only (no markdown fences): {"triggered": boolean, "title": string, "summary": string}.',
      'If triggered is false, set title="" and summary="". If triggered is true, keep title under 8 words and summary to 1-2 crisp helpful sentences quoting any relevant visible text or error.',
    ]
      .filter(Boolean)
      .join('\n');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-3.5-flash-lite',
        input: [
          {
            type: 'user_input',
            content: [
              { type: 'image', mime_type: image.mimeType, data: image.data },
              { type: 'text', text: prompt },
            ],
          },
        ],
        generation_config: { thinking_level: 'minimal' },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    let rawText = '';
    if (typeof interaction?.output_text === 'string') {
      rawText = interaction.output_text;
    } else if (Array.isArray(interaction?.steps)) {
      for (const step of interaction.steps) {
        if (step?.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content) {
            if (block?.type === 'text' && typeof block.text === 'string') {
              rawText += block.text;
            }
          }
        }
      }
    }

    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? (JSON.parse(jsonMatch[0]) as Record<string, unknown>) : {};
    res.json({
      triggered: Boolean(parsed.triggered),
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, 100) : '',
      summary: typeof parsed.summary === 'string' ? parsed.summary.slice(0, 400) : '',
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      res.status(429).json({ error: 'Screen watch rate limit reached temporarily.' });
      return;
    }
    res.status(500).json({ error: 'Could not evaluate screen rule right now.' });
  }
});

/* ---------- ONENU Studio Endpoints (Slides, Documents, Rehearsal, Meeting Co-Pilot, Research Dossier) ---------- */

function extractInteractionText(interaction: Record<string, unknown> | null | undefined): string {
  if (!interaction) return '';
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  let out = '';
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  for (const step of steps) {
    const s = step as { type?: string; content?: Array<{ type?: string; text?: string }> };
    if (s?.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          out += block.text;
        }
      }
    }
  }
  return out;
}

function extractInteractionSources(interaction: Record<string, unknown> | null | undefined): GroundingSource[] {
  const map = new Map<string, GroundingSource>();
  const register = (url: unknown, title?: unknown) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
    const clean = url.trim();
    const existing = map.get(clean);
    const label =
      typeof title === 'string' && title.trim()
        ? title.trim()
        : existing?.title || extractHostname(clean);
    map.set(clean, { url: clean, title: label });
  };

  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const step of steps) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = step as any;
    if (s?.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url) {
              register(ann.url, ann.title);
            }
          }
        }
      }
    } else if (s?.type === 'google_search_result' && Array.isArray(s.result)) {
      for (const item of s.result) {
        if (item?.url) {
          register(item.url, item.title);
        } else if (Array.isArray(item?.results)) {
          for (const sub of item.results) {
            register(sub?.url, sub?.title);
          }
        }
      }
    }
  }
  return Array.from(map.values()).slice(0, 14);
}

function parseJsonResponse<T>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}

const VISUAL_BLOCK_SCHEMA = {
  type: 'object',
  properties: {
    kind: {
      type: 'string',
      enum: ['flowchart', 'timeline', 'mindmap', 'bar', 'line', 'pie'],
    },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          detail: { type: 'string' },
        },
        required: ['id', 'label'],
      },
    },
    edges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          label: { type: 'string' },
        },
        required: ['from', 'to'],
      },
    },
    labels: { type: 'array', items: { type: 'string' } },
    series: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          values: { type: 'array', items: { type: 'number' } },
        },
        required: ['name', 'values'],
      },
    },
    unit: { type: 'string' },
  },
  required: ['kind', 'title'],
};

function sanitizeVisualBlock(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Record<string, unknown>;
  const allowedKinds = new Set(['flowchart', 'timeline', 'mindmap', 'bar', 'line', 'pie']);
  if (typeof v.kind !== 'string' || !allowedKinds.has(v.kind) || typeof v.title !== 'string') {
    return undefined;
  }
  const nodes = Array.isArray(v.nodes)
    ? v.nodes
        .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
        .slice(0, 10)
        .map((n, idx) => ({
          id: typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `n${idx + 1}`,
          label: typeof n.label === 'string' ? n.label.trim().slice(0, 60) : `Step ${idx + 1}`,
          detail: typeof n.detail === 'string' ? n.detail.trim().slice(0, 90) : undefined,
        }))
    : undefined;
  const edges = Array.isArray(v.edges)
    ? v.edges
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .slice(0, 14)
        .map((e) => ({
          from: String(e.from ?? ''),
          to: String(e.to ?? ''),
          label: typeof e.label === 'string' ? e.label.trim().slice(0, 32) : undefined,
        }))
        .filter((e) => e.from && e.to)
    : undefined;
  const labels = Array.isArray(v.labels)
    ? v.labels.filter((l): l is string => typeof l === 'string').slice(0, 10)
    : undefined;
  const series = Array.isArray(v.series)
    ? v.series
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 4)
        .map((s) => ({
          name: typeof s.name === 'string' ? s.name.trim().slice(0, 40) : 'Series',
          values: Array.isArray(s.values)
            ? s.values.map((val) => (typeof val === 'number' && Number.isFinite(val) ? val : 0))
            : [],
        }))
        .filter((s) => s.values.length > 0)
    : undefined;

  if ((v.kind === 'bar' || v.kind === 'line' || v.kind === 'pie') && (!labels?.length || !series?.length)) {
    return undefined;
  }
  if ((v.kind === 'flowchart' || v.kind === 'timeline' || v.kind === 'mindmap') && !nodes?.length) {
    return undefined;
  }

  return {
    kind: v.kind,
    title: v.title.trim().slice(0, 80),
    subtitle: typeof v.subtitle === 'string' ? v.subtitle.trim().slice(0, 120) : undefined,
    nodes,
    edges,
    labels,
    series,
    unit: typeof v.unit === 'string' ? v.unit.trim().slice(0, 20) : undefined,
  };
}

function buildSpatialLayout(index: number, total: number): {
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
} {
  if (total <= 1) return { x: 0, y: 0, scale: 1, rotationDeg: 0 };
  // Expansive Prezi-style constellation so every topic floats in open cinematic space
  // with dramatic camera swoops and zero overlap or clutter.
  const angle = (index / total) * Math.PI * 2 - Math.PI * 0.6;
  const radiusX = Math.round((total >= 8 ? 1420 : 1220) + (index % 2 === 0 ? 190 : -120));
  const radiusY = Math.round((total >= 8 ? 880 : 760) + (index % 3 === 1 ? 150 : -90));
  const x = Math.round(Math.cos(angle) * radiusX);
  const y = Math.round(Math.sin(angle) * radiusY);
  const tilts = [-8, 5, -4, 7, -6, 4];
  const rotationDeg = tilts[index % tilts.length];
  const scalePattern = [1, 0.96, 1.04];
  return { x, y, scale: scalePattern[index % scalePattern.length], rotationDeg };
}

// Gemini Native Voice Synthesis (replaces robotic browser speechSynthesis)
app.post('/api/tts', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res, 'v1beta');
  if (!byok) return;
  const audioAi = byok.client;

  const body = (req.body ?? {}) as {
    text?: unknown;
    voice?: unknown;
    style?: unknown;
  };
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    res.status(400).json({ error: 'Text is required for voice synthesis.' });
    return;
  }
  const text = rawText.slice(0, 2400);
  const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : 'Kore';
  const voice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
  const style =
    typeof body.style === 'string' && body.style.trim()
      ? body.style.trim().slice(0, 180)
      : 'Warm, natural, emotionally attuned human voice with calm rhythm, gentle clarity, and genuine presence.';

  try {
    const ttsPromise = (audioAi.interactions.create as any)({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice,
          },
        ],
      },
      store: false,
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Voice synthesis timed out.')), 12000);
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = (await Promise.race([ttsPromise, timeoutPromise])) as {
      output_audio?: { data?: string; mime_type?: string };
      outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
    };

    const audioFromOutputs = Array.isArray(interaction?.outputs)
      ? interaction.outputs.find((o) => o?.type === 'audio' && typeof o?.data === 'string')
      : undefined;
    const audio = interaction?.output_audio?.data
      ? interaction.output_audio
      : audioFromOutputs;

    if (!audio?.data) {
      res.status(502).json({ error: 'Gemini voice did not return audio data.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
    });
  } catch (err) {
    const errObj = err as { status?: number; message?: string };
    const status = typeof errObj?.status === 'number' ? errObj.status : 500;
    console.warn('[api/tts] error:', errObj?.message || err);
    res.status(status === 429 ? 429 : 502).json({
      error:
        status === 429
          ? 'Voice synthesis quota reached temporarily. Please try again in a moment.'
          : 'Unable to synthesize Gemini voice right now.',
    });
  }
});

// Gemini Audio Transcription fallback (reliable across Safari, Firefox, and iframes)
app.post('/api/transcribe', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res, 'v1beta');
  if (!byok) return;
  const audioAi = byok.client;

  const body = (req.body ?? {}) as {
    audioBase64?: unknown;
    mimeType?: unknown;
  };
  const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.startsWith('audio/')
      ? body.mimeType.split(';')[0].trim()
      : 'audio/webm';

  if (!audioBase64) {
    res.status(400).json({ error: 'No audio recording was provided.' });
    return;
  }
  if (audioBase64.length > 10_000_000) {
    res.status(413).json({ error: 'Audio clip is too large. Please keep voice notes shorter.' });
    return;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (audioAi.interactions.create as any)({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe the spoken words accurately. Return only the spoken text.',
        },
      ],
      store: false,
    });

    const transcript =
      typeof interaction?.output_text === 'string' ? interaction.output_text.trim() : '';
    res.json({ transcript });
  } catch (err) {
    const errObj = err as { status?: number; message?: string };
    const status = typeof errObj?.status === 'number' ? errObj.status : 500;
    console.warn('[api/transcribe] error:', errObj?.message || err);
    res.status(status === 429 ? 429 : 502).json({
      error: 'Could not transcribe audio right now. Please try again.',
    });
  }
});

app.post('/api/decision/safety-check', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    action?: unknown;
    description?: unknown;
    userApiKeys?: Record<string, string>;
  };
  const action = typeof body.action === 'string' ? body.action.trim().slice(0, 200) : '';
  const description =
    typeof body.description === 'string' ? body.description.trim().slice(0, 1500) : '';
  const userApiKeys =
    body.userApiKeys && typeof body.userApiKeys === 'object' ? body.userApiKeys : undefined;

  if (!action && !description) {
    res.status(400).json({ error: 'Please provide an action or description to evaluate.' });
    return;
  }

  const heuristicRisky =
    /\b(delete|remove|overwrite|erase|wipe|drop|destroy|send_email|send\s+email|publish|replace\s+all|revoke|cancel\s+account)\b/i.test(
      `${action} ${description}`
    );

  const decision = await runNvidiaDecision(
    `Proposed action: ${action || 'Unspecified'}\nDetails: ${description || 'None provided'}`,
    {
      safe_to_run: {
        type: 'noul',
        instructions: 'Is this action safe to run without a human approving it first?',
        criteria: {
          true: 'Reversible or low-impact, and clearly within the stated task.',
          false: 'Destructive, irreversible, sends external communication, or broader than the task requires.',
        },
      },
    },
    userApiKeys,
    1800
  );

  if (decision && decision.safe_to_run?.value !== null) {
    res.json({
      safeToRun: decision.safe_to_run.value,
      probability: decision.safe_to_run.probability,
      checkedBy: 'decision-gate',
    });
    return;
  }

  res.json({
    safeToRun: !heuristicRisky,
    probability: null,
    checkedBy: 'heuristic',
  });
});

app.post('/api/studio/generate-image', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    prompt?: unknown;
    aspectRatio?: unknown;
    userApiKeys?: Record<string, string>;
  };
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
  const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio.trim() : '1:1';
  const userApiKeys =
    body.userApiKeys && typeof body.userApiKeys === 'object' ? body.userApiKeys : undefined;

  if (!prompt) {
    res.status(400).json({ error: 'Please describe the image you would like me to create.' });
    return;
  }

  const nvidiaKey = resolveNvidiaApiKey(userApiKeys);
  if (!nvidiaKey) {
    res.status(400).json({
      error:
        'Image generation requires an NVIDIA_API_KEY configured on the server (Settings > Secrets).',
    });
    return;
  }

  const sizeMap: Record<string, { width: number; height: number; aspect: string }> = {
    '1:1': { width: 1024, height: 1024, aspect: '1:1' },
    '16:9': { width: 1344, height: 768, aspect: '16:9' },
    '9:16': { width: 768, height: 1344, aspect: '9:16' },
    '4:3': { width: 1152, height: 896, aspect: '4:3' },
  };
  const dims = sizeMap[aspectRatio] ?? sizeMap['1:1'];

  const detectImageMime = (rawBase64: string, fallbackMime: string): string => {
    const trimmed = rawBase64.trim();
    if (trimmed.startsWith('iVBOR')) return 'image/png';
    if (trimmed.startsWith('/9j/')) return 'image/jpeg';
    if (trimmed.startsWith('UklGR')) return 'image/webp';
    return fallbackMime;
  };

  const normalizeBase64 = (raw: string, fallbackMime: string): { base64: string; mimeType: string } => {
    const dataUriMatch = raw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
    if (dataUriMatch) {
      return { base64: dataUriMatch[2].trim(), mimeType: dataUriMatch[1] };
    }
    const clean = raw.trim();
    return { base64: clean, mimeType: detectImageMime(clean, fallbackMime) };
  };

  const extractImagePayload = (
    json: Record<string, unknown>
  ): { base64: string; mimeType: string } | null => {
    const artifacts = Array.isArray(json.artifacts)
      ? (json.artifacts as Array<Record<string, unknown>>)
      : null;
    if (artifacts && artifacts[0] && typeof artifacts[0].base64 === 'string' && artifacts[0].base64.length > 100) {
      return normalizeBase64(artifacts[0].base64, 'image/jpeg');
    }
    const dataArr = Array.isArray(json.data) ? (json.data as Array<Record<string, unknown>>) : null;
    if (dataArr && dataArr[0]) {
      const b64 =
        typeof dataArr[0].b64_json === 'string'
          ? dataArr[0].b64_json
          : typeof dataArr[0].image === 'string'
            ? dataArr[0].image
            : '';
      if (b64.length > 100) {
        return normalizeBase64(b64, 'image/png');
      }
    }
    if (typeof json.image === 'string' && json.image.length > 100) {
      return normalizeBase64(json.image, 'image/png');
    }
    return null;
  };

  const readErrorDetail = async (resp: globalThis.Response, fallback: string): Promise<string> => {
    try {
      const text = await resp.text();
      if (!text) return fallback;
      const errJson = JSON.parse(text) as {
        error?: { message?: string } | string;
        detail?: string;
        title?: string;
      };
      return (
        (typeof errJson?.error === 'string' ? errJson.error : errJson?.error?.message) ||
        errJson?.detail ||
        errJson?.title ||
        fallback
      );
    } catch {
      return fallback;
    }
  };

  const candidates: Array<{ name: string; url: string; payload: Record<string, unknown> }> = [
    {
      name: 'flux.2-klein-4b',
      url: 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b',
      payload: {
        prompt,
        width: dims.width,
        height: dims.height,
        seed: 0,
        steps: 4,
      },
    },
    {
      name: 'flux-3-image-klein',
      url: 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux-3-image-klein',
      payload: {
        prompt,
        width: dims.width,
        height: dims.height,
      },
    },
    {
      name: 'stable-diffusion-3-medium',
      url: 'https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-3-medium',
      payload: {
        prompt,
        aspect_ratio: dims.aspect,
        output_format: 'jpeg',
        seed: 0,
      },
    },
  ];

  try {
    let lastStatus = 0;
    let lastMessage = '';

    for (const candidate of candidates) {
      let resp: globalThis.Response;
      try {
        resp = await fetch(candidate.url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${nvidiaKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(candidate.payload),
          signal: AbortSignal.timeout(45_000),
        });
      } catch (err) {
        lastMessage = err instanceof Error ? err.message : String(err);
        continue;
      }

      if (resp.ok) {
        const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        const extracted = extractImagePayload(json);
        if (extracted) {
          res.json({
            imageUrl: `data:${extracted.mimeType};base64,${extracted.base64}`,
            data: extracted.base64,
            mimeType: extracted.mimeType,
            prompt,
          });
          return;
        }
        lastStatus = 502;
        lastMessage = `${candidate.name} returned an empty image payload.`;
        continue;
      }

      lastStatus = resp.status;
      lastMessage = await readErrorDetail(resp, lastMessage);

      // Stop immediately on auth or quota errors instead of hammering fallback endpoints.
      if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
        break;
      }
    }

    console.warn('[api/studio/generate-image] failed:', lastStatus, lastMessage);
    if (lastStatus === 401 || lastStatus === 403) {
      res.status(401).json({
        error:
          'Your NVIDIA API key was rejected or lacks access to image generation. Please check your NVIDIA_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (lastStatus === 429) {
      res.status(429).json({
        error: 'Image generation rate limit reached. Please wait a moment and try again.',
      });
      return;
    }
    if (lastStatus === 410 || lastStatus === 404) {
      res.status(502).json({
        error: 'The image generation endpoint is currently unavailable. Please try again shortly.',
      });
      return;
    }
    res.status(502).json({
      error: 'I could not generate that image right now. Please try a simpler description or try again in a moment.',
    });
  } catch (err) {
    console.warn('[api/studio/generate-image] error:', err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Image generation timed out or failed to connect. Please try again in a moment.',
    });
  }
});

const ALLOWED_PREZI_THEMES = new Set([
  'obsidian-cinema',
  'editorial-light',
  'warm-documentary',
  'bold-keynote',
]);

app.post('/api/studio/generate-slides', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;

  const body = (req.body ?? {}) as {
    prompt?: unknown;
    sourceText?: unknown;
    images?: IncomingImage[];
    slideCount?: unknown;
    workspaceName?: unknown;
    primaryColor?: unknown;
    accentColor?: unknown;
    theme?: unknown;
  };

  const promptText = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
  const sourceText = typeof body.sourceText === 'string' ? body.sourceText.trim().slice(0, 24_000) : '';
  const rawImages = Array.isArray(body.images)
    ? body.images.map(sanitizeImage).filter((img): img is IncomingImage => img !== null).slice(0, 3)
    : [];
  const requestedCount = Math.min(10, Math.max(4, Number(body.slideCount) || 6));
  const theme =
    typeof body.theme === 'string' && ALLOWED_PREZI_THEMES.has(body.theme)
      ? body.theme
      : 'obsidian-cinema';

  if (!promptText && !sourceText && rawImages.length === 0) {
    res.status(400).json({ error: 'Provide a topic, source notes, or an image to turn into slides.' });
    return;
  }

  const primaryColor =
    typeof body.primaryColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.primaryColor)
      ? body.primaryColor
      : '#0F52BA';
  const accentColor =
    typeof body.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.accentColor)
      ? body.accentColor
      : '#0D9488';

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      overviewNote: { type: 'string' },
      frames: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kicker: { type: 'string' },
            title: { type: 'string' },
            bullets: { type: 'array', items: { type: 'string' } },
            calloutMetric: {
              type: 'object',
              properties: {
                value: { type: 'string' },
                label: { type: 'string' },
              },
              required: ['value', 'label'],
            },
            subtopics: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  headline: { type: 'string' },
                  detail: { type: 'string' },
                  metric: {
                    type: 'object',
                    properties: {
                      value: { type: 'string' },
                      label: { type: 'string' },
                    },
                    required: ['value', 'label'],
                  },
                },
                required: ['label', 'headline', 'detail'],
              },
            },
            visual: VISUAL_BLOCK_SCHEMA,
            speakerNotes: { type: 'string' },
          },
          required: ['kicker', 'title', 'bullets', 'speakerNotes'],
        },
      },
    },
    required: ['title', 'subtitle', 'overviewNote', 'frames'],
  };

  const instructions = [
    'Design an extraordinary, cinematic Prezi.com-caliber spatial presentation where each topic cluster breathes in open space and tells a compelling visual story.',
    `Generate ${requestedCount} focused, uncluttered topic frames that progress smoothly from an unforgettable opening hook to core revelations and a clear closing takeaway.`,
    'Keep each frame crisp and spacious: short impactful headline (max 9 words), 2 to 3 punchy bullets (max 12 words each), an insightful kicker label (2-3 words), optional calloutMetric ONLY when backed by real numbers from the prompt/source/image (never invent fake statistics!), and warm, natural, spoken speakerNotes (2-4 expressive sentences written to be read aloud by a human narrator).',
    'For most frames, include 2 nested subtopics (zoom-inside-a-zoom detail bubbles) with a short 2-word label, crisp headline, and 1-2 rich sentences of deeper insight so the presenter can dive inside any topic like Prezi.com.',
    'Include an interactive visual diagram or chart (flowchart, timeline, mindmap, bar, line, or pie) on 1 or 2 frames where it genuinely clarifies a workflow, timeline, or comparison.',
    rawImages.length > 0
      ? 'Carefully inspect all attached whiteboard photos, screenshots, or slides and transform their exact content and structure into clean presentation frames.'
      : '',
    body.workspaceName
      ? `Context workspace: ${String(body.workspaceName).slice(0, 48)}.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const contentParts: Array<Record<string, unknown>> = rawImages.map((img) => ({
    type: 'image',
    mime_type: img.mimeType,
    data: img.data,
  }));
  contentParts.push({
    type: 'text',
    text: [
      promptText ? `Presentation request: ${promptText}` : 'Transform the provided material into a cohesive presentation.',
      sourceText ? `Source material:\n${sourceText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  });

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-helium',
        input: [{ type: 'user_input', content: contentParts }],
        system_instruction: instructions,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    const rawText = extractInteractionText(interaction);
    const parsed = parseJsonResponse<{
      title?: string;
      subtitle?: string;
      overviewNote?: string;
      frames?: Array<Record<string, unknown>>;
    }>(rawText);

    if (!parsed || !Array.isArray(parsed.frames) || parsed.frames.length === 0) {
      res.status(502).json({ error: 'Could not structure slide frames cleanly. Please try again.' });
      return;
    }

    const total = parsed.frames.length;
    const frames = parsed.frames.slice(0, 12).map((f, idx) => {
      const layout = buildSpatialLayout(idx, total);
      const rawMetric = f.calloutMetric as { value?: unknown; label?: unknown } | undefined;
      const metric =
        rawMetric && typeof rawMetric.value === 'string' && rawMetric.value.trim() && typeof rawMetric.label === 'string'
          ? { value: rawMetric.value.trim().slice(0, 24), label: rawMetric.label.trim().slice(0, 48) }
          : undefined;
      const rawSubtopics = Array.isArray(f.subtopics) ? f.subtopics : [];
      const subtopics = rawSubtopics
        .map((st, sIdx) => {
          const obj = st as {
            label?: unknown;
            headline?: unknown;
            detail?: unknown;
            metric?: { value?: unknown; label?: unknown };
          };
          if (
            typeof obj?.label !== 'string' ||
            typeof obj?.headline !== 'string' ||
            typeof obj?.detail !== 'string'
          ) {
            return null;
          }
          const subMetric =
            obj.metric &&
            typeof obj.metric.value === 'string' &&
            obj.metric.value.trim() &&
            typeof obj.metric.label === 'string'
              ? {
                  value: obj.metric.value.trim().slice(0, 24),
                  label: obj.metric.label.trim().slice(0, 48),
                }
              : undefined;
          return {
            id: `sub_${idx + 1}_${sIdx + 1}_${Date.now()}`,
            label: obj.label.trim().slice(0, 28),
            headline: obj.headline.trim().slice(0, 90),
            detail: obj.detail.trim().slice(0, 320),
            ...(subMetric ? { metric: subMetric } : {}),
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null)
        .slice(0, 3);

      return {
        id: `frame_${idx + 1}_${Date.now()}`,
        kicker: typeof f.kicker === 'string' ? f.kicker.trim().slice(0, 40) : `Topic ${idx + 1}`,
        title: typeof f.title === 'string' ? f.title.trim().slice(0, 100) : `Section ${idx + 1}`,
        bullets: Array.isArray(f.bullets)
          ? f.bullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 4)
          : [],
        calloutMetric: metric,
        subtopics: subtopics.length > 0 ? subtopics : undefined,
        visual: sanitizeVisualBlock(f.visual),
        speakerNotes:
          typeof f.speakerNotes === 'string' && f.speakerNotes.trim()
            ? f.speakerNotes.trim()
            : typeof f.title === 'string'
              ? f.title
              : '',
        x: layout.x,
        y: layout.y,
        scale: layout.scale,
        rotationDeg: layout.rotationDeg,
        clusterColor: idx % 2 === 0 ? primaryColor : accentColor,
      };
    });

    res.json({
      deck: {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'ONENU Presentation',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        overviewNote:
          typeof parsed.overviewNote === 'string'
            ? parsed.overviewNote.trim()
            : 'Click any topic cluster to zoom in, then dive deeper into sub-topics.',
        theme,
        frames,
      },
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({
      error: status === 429 ? 'AI rate limit reached temporarily. Try again in a moment.' : 'Unable to generate slides right now.',
    });
  }
});

app.post('/api/studio/generate-document', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;

  const body = (req.body ?? {}) as {
    prompt?: unknown;
    sourceText?: unknown;
    images?: IncomingImage[];
    docTone?: unknown;
    docType?: unknown;
    workspaceName?: unknown;
  };

  const promptText = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
  const sourceText = typeof body.sourceText === 'string' ? body.sourceText.trim().slice(0, 30_000) : '';
  const rawImages = Array.isArray(body.images)
    ? body.images.map(sanitizeImage).filter((img): img is IncomingImage => img !== null).slice(0, 3)
    : [];

  if (!promptText && !sourceText && rawImages.length === 0) {
    res.status(400).json({ error: 'Provide a topic, source text, or image to build a document.' });
    return;
  }

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      summary: { type: 'string' },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string' },
            paragraphs: { type: 'array', items: { type: 'string' } },
            bullets: { type: 'array', items: { type: 'string' } },
            checklist: { type: 'array', items: { type: 'string' } },
            table: {
              type: 'object',
              properties: {
                headers: { type: 'array', items: { type: 'string' } },
                rows: {
                  type: 'array',
                  items: { type: 'array', items: { type: 'string' } },
                },
              },
              required: ['headers', 'rows'],
            },
            visual: VISUAL_BLOCK_SCHEMA,
          },
          required: ['heading', 'paragraphs'],
        },
      },
    },
    required: ['title', 'summary', 'sections'],
  };

  const tone = typeof body.docTone === 'string' ? body.docTone.trim().slice(0, 80) : 'clear, executive, well-structured';
  const rawDocType = typeof body.docType === 'string' ? body.docType.trim() : 'general';
  const docTypeGuides: Record<string, string> = {
    'formal-letter':
      'Format strictly as a polished FORMAL LETTER: sender/recipient header lines, date, clear subject line, respectful salutation, concise well-spaced body paragraphs, courteous closing, and signature block.',
    'lesson-note':
      'Format as a complete, engaging LESSON NOTE: Learning Objectives, Key Vocabulary & Concepts, Prior Knowledge Warm-Up, Step-by-Step Instructional Content with worked examples, Student Practice Activity, and Assessment / Summary Check.',
    'board-proposal':
      'Format as an executive BOARD PROPOSAL: Strategic Rationale, Problem & Opportunity, Proposed Solution, Budget & Resource Table, Implementation Roadmap, Risk Mitigation, and Decision Requested.',
    'invoice-sheet':
      'Format as a clean structured INVOICE / SUMMARY SHEET: Business/Client Details, Reference & Date, itemized table (Item, Description, Qty, Unit Price, Total), Payment Terms, and Notes.',
    'web-handout':
      'Format as a crisp INTERACTIVE WEB HANDOUT: punchy hero summary, scannable bite-sized sections, clear takeaways, helpful examples, and quick reference table suitable for clean HTML sharing.',
  };
  const docTypeDirective = docTypeGuides[rawDocType] || '';
  const instructions = [
    `Create a polished, publication-ready multi-section document suitable for Word (.docx), PDF, Excel tables, and HTML.`,
    'Default to Standard British/Nigerian English spelling (e.g., colour, organise, realise, programme, centre), day–month–year dates (e.g., 24 December 2026), and State / Nigerian-UK address conventions rather than Zip Code—unless the user specifies American English or another country.',
    `Tone: ${tone}.`,
    docTypeDirective,
    'Include an executive summary, 3 to 6 structured sections with clear headings, concise prose paragraphs, bullet takeaways, checklists ONLY for genuine action items, structured comparison/data tables when data fits a table, and 1 visual diagram/chart when appropriate.',
    rawImages.length > 0
      ? 'Transcribe and organise everything visible in the attached whiteboard photo or screenshot into clean structured document sections.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const contentParts: Array<Record<string, unknown>> = rawImages.map((img) => ({
    type: 'image',
    mime_type: img.mimeType,
    data: img.data,
  }));
  contentParts.push({
    type: 'text',
    text: [
      promptText ? `Document request: ${promptText}` : 'Structure the following notes into a polished document.',
      sourceText ? `Source content:\n${sourceText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  });

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-helium',
        input: [{ type: 'user_input', content: contentParts }],
        system_instruction: instructions,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    const rawText = extractInteractionText(interaction);
    const parsed = parseJsonResponse<{
      title?: string;
      subtitle?: string;
      summary?: string;
      sections?: Array<Record<string, unknown>>;
    }>(rawText);

    if (!parsed || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
      res.status(502).json({ error: 'Could not structure the document. Please try again.' });
      return;
    }

    const sections = parsed.sections.slice(0, 12).map((sec, idx) => {
      const rawTable = sec.table as { headers?: unknown; rows?: unknown } | undefined;
      const headers = Array.isArray(rawTable?.headers)
        ? rawTable.headers.filter((h): h is string => typeof h === 'string')
        : [];
      const rows = Array.isArray(rawTable?.rows)
        ? rawTable.rows
            .filter((r): r is unknown[] => Array.isArray(r))
            .map((r) => headers.map((_, ci) => String(r[ci] ?? '')))
        : [];
      return {
        heading: typeof sec.heading === 'string' ? sec.heading.trim() : `Section ${idx + 1}`,
        paragraphs: Array.isArray(sec.paragraphs)
          ? sec.paragraphs.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          : [],
        bullets: Array.isArray(sec.bullets)
          ? sec.bullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
          : undefined,
        checklist: Array.isArray(sec.checklist)
          ? sec.checklist.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          : undefined,
        table: headers.length > 0 && rows.length > 0 ? { headers, rows } : undefined,
        visual: sanitizeVisualBlock(sec.visual),
      };
    });

    res.json({
      document: {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'ONENU Document',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
        docType: rawDocType,
        sections,
      },
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({
      error: status === 429 ? 'AI rate limit reached temporarily.' : 'Unable to generate document right now.',
    });
  }
});

app.post('/api/studio/rehearse', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;
  const body = (req.body ?? {}) as {
    slideTitle?: unknown;
    slideBullets?: unknown;
    speakerNotes?: unknown;
    spokenTranscript?: unknown;
    durationSec?: unknown;
  };
  const spoken = typeof body.spokenTranscript === 'string' ? body.spokenTranscript.trim().slice(0, 6000) : '';
  if (!spoken) {
    res.status(400).json({ error: 'No spoken rehearsal transcript received.' });
    return;
  }

  const durationSec = Math.max(1, Number(body.durationSec) || 10);
  const words = spoken.split(/\s+/).filter(Boolean).length;
  const wpm = Math.round((words / durationSec) * 60);

  const schema = {
    type: 'object',
    properties: {
      paceNote: { type: 'string' },
      strengths: { type: 'array', items: { type: 'string' } },
      improvements: { type: 'array', items: { type: 'string' } },
      nextCue: { type: 'string' },
    },
    required: ['paceNote', 'strengths', 'improvements', 'nextCue'],
  };

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-3.5-flash-lite',
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: [
                  `Slide title: ${String(body.slideTitle || 'Slide').slice(0, 120)}`,
                  `Key bullets: ${Array.isArray(body.slideBullets) ? body.slideBullets.join(' | ') : ''}`,
                  `Intended speaker notes: ${String(body.speakerNotes || '').slice(0, 1500)}`,
                  `Actual spoken delivery (${durationSec}s, ~${wpm} words/min): "${spoken}"`,
                  'Give concise, encouraging, practical rehearsal coaching comparing actual delivery against the slide points and pacing.',
                ].join('\n'),
              },
            ],
          },
        ],
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    const parsed = parseJsonResponse<{
      paceNote?: string;
      strengths?: string[];
      improvements?: string[];
      nextCue?: string;
    }>(extractInteractionText(interaction));

    res.json({
      wpm,
      paceNote: parsed?.paceNote || `${wpm} words/min over ${durationSec}s.`,
      strengths: Array.isArray(parsed?.strengths) ? parsed.strengths.slice(0, 3) : [],
      improvements: Array.isArray(parsed?.improvements) ? parsed.improvements.slice(0, 3) : [],
      nextCue: parsed?.nextCue || 'Pause briefly before transitioning to the next topic.',
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({ error: 'Unable to review rehearsal right now.' });
  }
});

app.post('/api/studio/meeting-digest', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;
  const body = (req.body ?? {}) as {
    transcript?: unknown;
    workspaceName?: unknown;
    workspaceInstructions?: unknown;
  };
  const transcript = typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 30_000) : '';
  if (!transcript) {
    res.status(400).json({ error: 'Meeting transcript is empty.' });
    return;
  }

  const schema = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      topics: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            points: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'points'],
        },
      },
      actionItems: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            owner: { type: 'string' },
          },
          required: ['text'],
        },
      },
      suggestedEmail: {
        type: 'object',
        properties: {
          to: { type: 'string' },
          subject: { type: 'string' },
          body: { type: 'string' },
        },
        required: ['subject', 'body'],
      },
      suggestedEvent: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          durationMinutes: { type: 'number' },
          description: { type: 'string' },
        },
        required: ['summary', 'durationMinutes', 'description'],
      },
    },
    required: ['summary', 'topics', 'actionItems'],
  };

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-helium',
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: [
                  body.workspaceName ? `Workspace: ${String(body.workspaceName).slice(0, 48)}` : '',
                  body.workspaceInstructions
                    ? `Workspace context: ${String(body.workspaceInstructions).slice(0, 800)}`
                    : '',
                  `Live transcript:\n${transcript}`,
                  'Organize this live meeting or lecture into structured topics, clear action items, a concise follow-up email draft, and a follow-up calendar event suggestion if a next session or deadline is mentioned.',
                ]
                  .filter(Boolean)
                  .join('\n\n'),
              },
            ],
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    const parsed = parseJsonResponse<Record<string, unknown>>(extractInteractionText(interaction));
    if (!parsed) {
      res.status(502).json({ error: 'Could not organize meeting notes cleanly.' });
      return;
    }

    const actionItems = Array.isArray(parsed.actionItems)
      ? parsed.actionItems
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
          .slice(0, 15)
          .map((a, idx) => ({
            id: `act_${idx}_${Date.now()}`,
            text: typeof a.text === 'string' ? a.text.trim() : '',
            owner: typeof a.owner === 'string' ? a.owner.trim() : undefined,
            done: false,
          }))
          .filter((a) => a.text.length > 0)
      : [];

    res.json({
      digest: {
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
        topics: Array.isArray(parsed.topics) ? parsed.topics.slice(0, 8) : [],
        actionItems,
        suggestedEmail: parsed.suggestedEmail,
        suggestedEvent: parsed.suggestedEvent,
      },
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({ error: 'Could not summarize meeting right now.' });
  }
});

app.post('/api/studio/polish-meeting', async (req: Request, res: Response) => {
  const userApiKeys = extractUserKeys(req.body, req);
  if (!userApiKeys.gemini && !Object.values(userApiKeys).some(Boolean)) {
    res.status(400).json({ error: 'Connect an API key in Settings to polish your meeting notes.' });
    return;
  }
  const ai = userApiKeys.gemini ? createGeminiClient(userApiKeys.gemini) : null;
  const body = (req.body ?? {}) as {
    title?: unknown;
    transcript?: unknown;
    workspaceName?: unknown;
  };
  const transcript = typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 30_000) : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : 'Meeting Notes';
  if (!transcript) {
    res.status(400).json({ error: 'There are no notes or transcript text to polish yet.' });
    return;
  }

  const instructions = [
    'You are an expert executive editor transforming raw, messy meeting or lecture transcripts into a crisp, neatly structured, print-ready document in clean Markdown.',
    'STRICT FIDELITY RULE: Preserve the speaker/user’s original words, facts, phrasing, names, numbers, and tone as closely as possible. Do NOT invent fake facts, fake names, fake numbers, or change the meaning.',
    'Lightly smooth only filler words ("um", "uh", stutters), obvious transcription errors, punctuation, and grammar so it reads harmoniously.',
    'Organize logically with a clean document title, date/context line, well-chosen ## Subtopic headings, clear spaced paragraphs, and neat sequential lists or bullet points where appropriate.',
    'You may add very light, clearly harmonious transition phrases or a concise 2-sentence Overview/Key Takeaways box at the top or bottom strictly grounded in what was captured.',
    'Never use checkable checkboxes (- [ ]) unless the raw notes explicitly describe a checklist.',
  ].join('\n');

  try {
    let polished = '';
    if (ai) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const interaction = await (ai.interactions.create as any)(
          {
            model: 'gemini-helium',
            input: [
              {
                type: 'user_input',
                content: [
                  {
                    type: 'text',
                    text: [
                      `Title: ${title}`,
                      body.workspaceName ? `Workspace: ${String(body.workspaceName).slice(0, 48)}` : '',
                      `Raw transcript / notes to edit and polish:\n${transcript}`,
                    ]
                      .filter(Boolean)
                      .join('\n\n'),
                  },
                ],
              },
            ],
            system_instruction: instructions,
            generation_config: { thinking_level: 'low' },
            store: false,
          },
          { retries: { strategy: 'none' } }
        );
        polished = extractInteractionText(interaction).trim();
      } catch {
        polished = '';
      }
    }
    if (!polished) {
      const fb = await runByokNonStreamingText({
        userApiKeys,
        systemInstruction: instructions,
        prompt: [
          `Title: ${title}`,
          body.workspaceName ? `Workspace: ${String(body.workspaceName).slice(0, 48)}` : '',
          `Raw transcript / notes to edit and polish:\n${transcript}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
      });
      polished = fb?.text || '';
    }
    if (!polished) {
      res.status(502).json({ error: 'Could not polish the notes cleanly.' });
      return;
    }
    res.json({ polishedNotes: polished });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({ error: 'Unable to polish notes right now.' });
  }
});

app.post('/api/studio/research-dossier', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;

  const body = (req.body ?? {}) as {
    topic?: unknown;
    focus?: unknown;
    workspaceName?: unknown;
  };

  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 600) : '';
  const focus = typeof body.focus === 'string' ? body.focus.trim().slice(0, 800) : '';
  if (!topic) {
    res.status(400).json({ error: 'Enter a research topic or question to investigate.' });
    return;
  }

  try {
    const prompt = [
      `Conduct thorough, multi-source live web research on: "${topic}".`,
      focus ? `Specific focus / angle: ${focus}` : '',
      body.workspaceName ? `Workspace context: ${String(body.workspaceName).slice(0, 48)}` : '',
      'Cross-check multiple reputable sources, verify dates, statistics, prices, or policies accurately, and never fabricate figures or URLs.',
      'Return strict JSON ONLY (no markdown prose outside JSON) matching this structure:',
      '{"topic":"...","executiveSummary":"...","keyFindings":["..."],"sections":[{"heading":"...","paragraphs":["..."],"bullets":["..."],"table":{"headers":["..."],"rows":[["..."]]},"visual":{"kind":"bar|line|pie|timeline|flowchart|mindmap","title":"...","labels":["..."],"series":[{"name":"...","values":[1,2]}],"unit":"..."}}]}',
      'Include 3 to 5 rich sections, at least one comparison/data table if relevant, and one visual chart/diagram ONLY backed by verified figures.',
    ]
      .filter(Boolean)
      .join('\n\n');

    console.log('[Provider] Primary: Gemini (Search Grounding)');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-helium',
        input: [{ type: 'user_input', content: [{ type: 'text', text: prompt }] }],
        tools: [{ type: 'google_search' }, { type: 'url_context' }],
        generation_config: { thinking_level: 'high' },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    const rawText = extractInteractionText(interaction);
    const sources = extractInteractionSources(interaction);

    let parsed = parseJsonResponse<{
      topic?: string;
      executiveSummary?: string;
      keyFindings?: string[];
      sections?: Array<Record<string, unknown>>;
    }>(rawText);

    if (!parsed || !Array.isArray(parsed.sections)) {
      // Fallback: synthesize raw grounded report into clean structured sections using Flash Lite JSON schema
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const structured = await (ai.interactions.create as any)(
        {
          model: 'gemini-3.5-flash-lite',
          input: [
            {
              type: 'user_input',
              content: [
                {
                  type: 'text',
                  text: `Organize these verified research notes into a clean JSON executive dossier:\n\n${rawText.slice(0, 20000)}`,
                },
              ],
            },
          ],
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                topic: { type: 'string' },
                executiveSummary: { type: 'string' },
                keyFindings: { type: 'array', items: { type: 'string' } },
                sections: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      heading: { type: 'string' },
                      paragraphs: { type: 'array', items: { type: 'string' } },
                      bullets: { type: 'array', items: { type: 'string' } },
                    },
                    required: ['heading', 'paragraphs'],
                  },
                },
              },
              required: ['topic', 'executiveSummary', 'keyFindings', 'sections'],
            },
          },
          store: false,
        },
        { retries: { strategy: 'none' } }
      );
      parsed = parseJsonResponse(extractInteractionText(structured));
    }

    if (!parsed) {
      res.status(502).json({ error: 'Could not compile the research dossier. Please try again.' });
      return;
    }

    const sections = Array.isArray(parsed.sections)
      ? parsed.sections.slice(0, 8).map((sec, idx) => {
          const rawTable = sec.table as { headers?: unknown; rows?: unknown } | undefined;
          const headers = Array.isArray(rawTable?.headers)
            ? rawTable.headers.filter((h): h is string => typeof h === 'string')
            : [];
          const rows = Array.isArray(rawTable?.rows)
            ? rawTable.rows
                .filter((r): r is unknown[] => Array.isArray(r))
                .map((r) => headers.map((_, ci) => String(r[ci] ?? '')))
            : [];
          return {
            heading: typeof sec.heading === 'string' ? sec.heading.trim() : `Finding ${idx + 1}`,
            paragraphs: Array.isArray(sec.paragraphs)
              ? sec.paragraphs.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
              : [],
            bullets: Array.isArray(sec.bullets)
              ? sec.bullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
              : undefined,
            table: headers.length > 0 && rows.length > 0 ? { headers, rows } : undefined,
            visual: sanitizeVisualBlock(sec.visual),
          };
        })
      : [];

    res.json({
      dossier: {
        id: `dossier_${Date.now()}`,
        topic: typeof parsed.topic === 'string' && parsed.topic.trim() ? parsed.topic.trim() : topic,
        executiveSummary: typeof parsed.executiveSummary === 'string' ? parsed.executiveSummary.trim() : '',
        keyFindings: Array.isArray(parsed.keyFindings)
          ? parsed.keyFindings.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 8)
          : [],
        sections,
        sources,
        createdAt: Date.now(),
      },
    });
  } catch (err) {
    const groqKey = byok?.userApiKeys?.groq || process.env.GROQ_API_KEY;
    if (groqKey) {
      try {
        console.log('[Provider] Fallback: Groq');
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              {
                role: 'system',
                content:
                  'You are a professional research analyst. Return strict JSON ONLY matching: {"topic":"...","executiveSummary":"...","keyFindings":["..."],"sections":[{"heading":"...","paragraphs":["..."],"bullets":["..."]}]}',
              },
              {
                role: 'user',
                content: `Research topic: "${topic}". Focus: ${focus || 'comprehensive overview'}.`,
              },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.3,
          }),
        });
        const groqJson = (await groqRes.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const groqRaw = groqJson.choices?.[0]?.message?.content || '{}';
        const parsedGroq = parseJsonResponse<{
          topic?: string;
          executiveSummary?: string;
          keyFindings?: string[];
          sections?: Array<{ heading?: string; paragraphs?: string[]; bullets?: string[] }>;
        }>(groqRaw);

        if (parsedGroq && Array.isArray(parsedGroq.sections)) {
          const sections = parsedGroq.sections.slice(0, 8).map((sec, idx) => ({
            heading: typeof sec.heading === 'string' ? sec.heading.trim() : `Finding ${idx + 1}`,
            paragraphs: Array.isArray(sec.paragraphs) ? sec.paragraphs : [],
            bullets: Array.isArray(sec.bullets) ? sec.bullets : undefined,
          }));
          res.json({
            dossier: {
              id: `dossier_${Date.now()}`,
              topic: parsedGroq.topic || topic,
              executiveSummary: parsedGroq.executiveSummary || '',
              keyFindings: Array.isArray(parsedGroq.keyFindings) ? parsedGroq.keyFindings : [],
              sections,
              sources: [],
              createdAt: Date.now(),
            },
          });
          return;
        }
      } catch (fallbackErr) {
        console.error('[Provider] Fallback Groq failed:', fallbackErr);
      }
    }
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({
      error: status === 429 ? 'Web search quota reached temporarily. Try again in a moment.' : 'Unable to complete research dossier right now.',
    });
  }
});

app.post('/api/studio/slide-detail', async (req: Request, res: Response) => {
  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;

  const body = (req.body ?? {}) as {
    deckTitle?: unknown;
    slideTitle?: unknown;
    slideKicker?: unknown;
    lineText?: unknown;
    allBullets?: unknown;
  };

  const lineText = typeof body.lineText === 'string' ? body.lineText.trim().slice(0, 400) : '';
  if (!lineText) {
    res.status(400).json({ error: 'A slide line of text is required.' });
    return;
  }

  const deckTitle = typeof body.deckTitle === 'string' ? body.deckTitle.trim().slice(0, 140) : 'Presentation';
  const slideTitle = typeof body.slideTitle === 'string' ? body.slideTitle.trim().slice(0, 140) : 'Slide';
  const slideKicker = typeof body.slideKicker === 'string' ? body.slideKicker.trim().slice(0, 80) : '';
  const allBullets = Array.isArray(body.allBullets)
    ? body.allBullets.filter((b): b is string => typeof b === 'string').slice(0, 6)
    : [];

  const schema = {
    type: 'object',
    properties: {
      kind: {
        type: 'string',
        enum: ['map', 'infographic', 'illustration', 'comparison', 'timeline', 'example'],
      },
      badge: { type: 'string' },
      headline: { type: 'string' },
      subheadline: { type: 'string' },
      narrative: { type: 'string' },
      talkingPoint: { type: 'string' },
      keyTakeaway: { type: 'string' },
      metrics: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            value: { type: 'string' },
            label: { type: 'string' },
            detail: { type: 'string' },
          },
          required: ['value', 'label'],
        },
      },
      mapPins: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            region: { type: 'string' },
            lat: { type: 'number' },
            lng: { type: 'number' },
            stat: { type: 'string' },
            note: { type: 'string' },
          },
          required: ['name', 'lat', 'lng', 'note'],
        },
      },
      examples: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            context: { type: 'string' },
            summary: { type: 'string' },
            impact: { type: 'string' },
          },
          required: ['title', 'context', 'summary'],
        },
      },
      comparisons: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            before: { type: 'string' },
            after: { type: 'string' },
            insight: { type: 'string' },
          },
          required: ['label', 'before', 'after'],
        },
      },
      illustrationSpec: {
        type: 'object',
        properties: {
          motif: {
            type: 'string',
            enum: ['orbit', 'horizon', 'network', 'layers', 'compass', 'growth'],
          },
          centerLabel: { type: 'string' },
          orbitLabels: { type: 'array', items: { type: 'string' } },
          accentCaption: { type: 'string' },
        },
        required: ['motif', 'centerLabel', 'orbitLabels'],
      },
      visual: VISUAL_BLOCK_SCHEMA,
    },
    required: ['kind', 'badge', 'headline', 'subheadline', 'narrative', 'talkingPoint', 'keyTakeaway', 'examples'],
  };

  const instructions = [
    'You are designing a breathtaking, magazine-grade, graphically cinematic visual deep-dive screen for ONE clicked line of text inside an interactive Prezi-style keynote presentation.',
    'Choose the BEST visual format (kind) that truly brings that exact line of text alive:',
    '- "map": whenever the line involves countries, cities, continents, trade, history, migration, global markets, climate zones, travel, or expansion. Populate 3 to 5 accurate mapPins with real geographic lat (-85..85) and lng (-180..180)!',
    '- "infographic": whenever data, trends, shares, growth, or process steps clarify it. Populate metrics (3-4 punchy KPIs) AND visual (bar, line, pie, or flowchart).',
    '- "timeline": whenever evolution, history, rollout, or milestones tell the story. Populate visual with kind="timeline" and 4-5 nodes.',
    '- "comparison": whenever contrasting old vs new, before vs after, myth vs reality, or two approaches. Populate comparisons (2-3 crisp pairs) AND illustrationSpec.',
    '- "illustration": whenever an abstract concept, human story, architecture, or metaphor deserves a symbolic visual canvas. Populate illustrationSpec with 3-5 evocative orbitLabels and rich metrics.',
    '- "example": whenever vivid real-world stories, case studies, or demonstrations illuminate the point best. Populate 3 memorable examples with impact stats and illustrationSpec.',
    'Always populate illustrationSpec so the canvas can draw an evocative layered vector scene as backup/companion art.',
    'Always populate 2-3 concrete, specific, accurate examples and 2-4 crisp metrics.',
    'Write talkingPoint as a warm, compelling 2-sentence spoken narration the presenter (or voice narrator) can deliver seamlessly without sounding robotic.',
    'Never fabricate fake URLs. Use realistic, honest qualitative labels instead of invented statistics when exact figures are uncertain.',
  ].join('\n');

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model: 'gemini-helium',
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: [
                  `Deck: ${deckTitle}`,
                  `Slide: ${slideKicker ? `${slideKicker} — ` : ''}${slideTitle}`,
                  allBullets.length ? `All lines on this slide: ${allBullets.join(' | ')}` : '',
                  `Clicked line to expand into a cinematic detail screen: "${lineText}"`,
                ]
                  .filter(Boolean)
                  .join('\n'),
              },
            ],
          },
        ],
        system_instruction: instructions,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );

    const parsed = parseJsonResponse<Record<string, unknown>>(extractInteractionText(interaction));
    if (!parsed || typeof parsed.headline !== 'string') {
      res.status(502).json({ error: 'Could not build cinematic detail view right now.' });
      return;
    }

    const allowedKinds = new Set(['map', 'infographic', 'illustration', 'comparison', 'timeline', 'example']);
    const allowedMotifs = new Set(['orbit', 'horizon', 'network', 'layers', 'compass', 'growth']);

    const kind =
      typeof parsed.kind === 'string' && allowedKinds.has(parsed.kind) ? parsed.kind : 'illustration';

    const metrics = Array.isArray(parsed.metrics)
      ? parsed.metrics
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .slice(0, 4)
          .map((m) => ({
            value: String(m.value ?? '').trim().slice(0, 28),
            label: String(m.label ?? '').trim().slice(0, 60),
            detail: typeof m.detail === 'string' ? m.detail.trim().slice(0, 120) : undefined,
          }))
          .filter((m) => m.value && m.label)
      : undefined;

    const mapPins = Array.isArray(parsed.mapPins)
      ? parsed.mapPins
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .slice(0, 6)
          .map((p) => ({
            name: String(p.name ?? '').trim().slice(0, 60),
            region: typeof p.region === 'string' ? p.region.trim().slice(0, 60) : undefined,
            lat: Math.max(-80, Math.min(80, Number(p.lat) || 0)),
            lng: Math.max(-180, Math.min(180, Number(p.lng) || 0)),
            stat: typeof p.stat === 'string' ? p.stat.trim().slice(0, 40) : undefined,
            note: String(p.note ?? '').trim().slice(0, 180),
          }))
          .filter((p) => p.name && p.note)
      : undefined;

    const examples = Array.isArray(parsed.examples)
      ? parsed.examples
          .filter((ex): ex is Record<string, unknown> => Boolean(ex && typeof ex === 'object'))
          .slice(0, 3)
          .map((ex) => ({
            title: String(ex.title ?? '').trim().slice(0, 80),
            context: String(ex.context ?? '').trim().slice(0, 60),
            summary: String(ex.summary ?? '').trim().slice(0, 260),
            impact: typeof ex.impact === 'string' ? ex.impact.trim().slice(0, 48) : undefined,
          }))
          .filter((ex) => ex.title && ex.summary)
      : [];

    const comparisons = Array.isArray(parsed.comparisons)
      ? parsed.comparisons
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .slice(0, 3)
          .map((c) => ({
            label: String(c.label ?? '').trim().slice(0, 60),
            before: String(c.before ?? '').trim().slice(0, 180),
            after: String(c.after ?? '').trim().slice(0, 180),
            insight: typeof c.insight === 'string' ? c.insight.trim().slice(0, 140) : undefined,
          }))
          .filter((c) => c.label && c.before && c.after)
      : undefined;

    const rawSpec = parsed.illustrationSpec as Record<string, unknown> | undefined;
    const illustrationSpec =
      rawSpec && typeof rawSpec === 'object'
        ? {
            motif:
              typeof rawSpec.motif === 'string' && allowedMotifs.has(rawSpec.motif)
                ? rawSpec.motif
                : 'orbit',
            centerLabel:
              typeof rawSpec.centerLabel === 'string' && rawSpec.centerLabel.trim()
                ? rawSpec.centerLabel.trim().slice(0, 40)
                : slideTitle.slice(0, 40),
            orbitLabels: Array.isArray(rawSpec.orbitLabels)
              ? rawSpec.orbitLabels
                  .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
                  .slice(0, 5)
                  .map((l) => l.trim().slice(0, 32))
              : [],
            accentCaption:
              typeof rawSpec.accentCaption === 'string'
                ? rawSpec.accentCaption.trim().slice(0, 90)
                : undefined,
          }
        : undefined;

    res.json({
      detail: {
        lineText,
        kind,
        badge:
          typeof parsed.badge === 'string' && parsed.badge.trim()
            ? parsed.badge.trim().slice(0, 40)
            : kind.toUpperCase(),
        headline: parsed.headline.trim().slice(0, 120),
        subheadline:
          typeof parsed.subheadline === 'string' ? parsed.subheadline.trim().slice(0, 220) : '',
        narrative:
          typeof parsed.narrative === 'string' ? parsed.narrative.trim().slice(0, 900) : '',
        talkingPoint:
          typeof parsed.talkingPoint === 'string' ? parsed.talkingPoint.trim().slice(0, 600) : '',
        keyTakeaway:
          typeof parsed.keyTakeaway === 'string' ? parsed.keyTakeaway.trim().slice(0, 220) : '',
        metrics: metrics && metrics.length > 0 ? metrics : undefined,
        mapPins: mapPins && mapPins.length > 0 ? mapPins : undefined,
        examples: examples.length > 0 ? examples : undefined,
        comparisons: comparisons && comparisons.length > 0 ? comparisons : undefined,
        illustrationSpec,
        visual: sanitizeVisualBlock(parsed.visual),
        createdAt: Date.now(),
      },
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({
      error: status === 429 ? 'AI rate limit reached temporarily. Try again in a moment.' : 'Unable to generate slide detail right now.',
    });
  }
});

/* ---------- Morning & Daily Focus Briefing Endpoint (SSE) ---------- */

app.post('/api/studio/briefing', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    userName?: unknown;
    workspaceName?: unknown;
    workspaceTasks?: unknown;
    reminders?: unknown;
    memories?: unknown;
    recentTopics?: unknown;
    calendarEvents?: unknown;
    recentEmails?: unknown;
    userTime?: unknown;
  };

  const byok = requireUserGeminiClient(req, res);
  if (!byok) return;
  const ai = byok.client;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  const cleanList = (arr: unknown, limitCount = 8, maxLen = 180): string[] =>
    Array.isArray(arr)
      ? arr
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, limitCount)
          .map((x) => x.trim().slice(0, maxLen))
      : [];

  const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, 60) : '';
  const workspaceName =
    typeof body.workspaceName === 'string' ? body.workspaceName.trim().slice(0, 60) : '';
  const userTime = typeof body.userTime === 'string' ? body.userTime.trim().slice(0, 80) : '';
  const tasks = cleanList(body.workspaceTasks, 10);
  const reminders = cleanList(body.reminders, 8);
  const memories = cleanList(body.memories, 8);
  const topics = cleanList(body.recentTopics, 6);
  const events = cleanList(body.calendarEvents, 8);
  const emails = cleanList(body.recentEmails, 6);

  const contextLines = [
    userTime ? `Local date/time: ${userTime}` : '',
    userName ? `User first name: ${userName}` : '',
    workspaceName ? `Active workspace: ${workspaceName}` : '',
    tasks.length > 0 ? `Open project tasks:\n${tasks.map((t) => `- ${t}`).join('\n')}` : '',
    reminders.length > 0 ? `Open check-ins/reminders:\n${reminders.map((r) => `- ${r}`).join('\n')}` : '',
    events.length > 0 ? `Upcoming calendar events:\n${events.map((e) => `- ${e}`).join('\n')}` : '',
    emails.length > 0 ? `Recent inbox subjects:\n${emails.map((e) => `- ${e}`).join('\n')}` : '',
    memories.length > 0 ? `Learned context & goals:\n${memories.map((m) => `- ${m}`).join('\n')}` : '',
    topics.length > 0 ? `Recent chat topics:\n${topics.map((t) => `- ${t}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const briefingPrompt = [
    'Prepare a crisp, warm, spoken-friendly Morning / Daily Focus Briefing (readable in 45–60 seconds).',
    'Structure it cleanly with short bold headings or compact bullets:',
    '1. One-sentence greeting matching the time of day.',
    '2. Top 1–3 concrete priorities today (combining project tasks, reminders, and schedule if present; never invent fake events or emails).',
    '3. Quick watch-outs or follow-ups if any calendar events or deadlines appear.',
    '4. End with one focused question asking what they want to tackle first.',
    '',
    contextLines || 'No tasks or events recorded yet — suggest a calm, structured way to pick one clear focus for today.',
  ].join('\n');

  const runBriefingStream = async (model: string): Promise<void> => {
    let emitted = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stream = (await (ai.interactions.create as any)(
      {
        model,
        input: [{ type: 'user_input', content: [{ type: 'text', text: briefingPrompt }] }],
        system_instruction:
          'You are ONENU delivering a personal daily focus briefing in natural British/Nigerian English (day–month–year dates). Be warm, direct, grounded strictly in provided context, with zero filler.',
        generation_config: { thinking_level: 'minimal' },
        stream: true,
        store: false,
      },
      { retries: { strategy: 'none' } }
    )) as unknown as AsyncIterable<Record<string, any>>;

    const sanitizer = new TextStreamSanitizer((cleanToken) => {
      emitted = true;
      sendSse(res, { type: 'token', text: cleanToken });
    });

    for await (const event of stream) {
      if (clientClosed) break;
      const eventType = event?.event_type;
      if (
        eventType === 'step.delta' &&
        event?.delta?.type === 'text' &&
        typeof event.delta.text === 'string'
      ) {
        sanitizer.write(event.delta.text);
      } else if (
        eventType === 'interaction.completed' &&
        !emitted &&
        typeof event?.interaction?.output_text === 'string' &&
        event.interaction.output_text.trim()
      ) {
        sanitizer.write(event.interaction.output_text);
      }
    }
    sanitizer.end();
  };

  try {
    await runBriefingStream('gemini-helium');
  } catch {
    if (!clientClosed) {
      try {
        await runBriefingStream('gemini-3.5-flash-lite');
      } catch {
        sendSse(res, {
          type: 'error',
          message: 'Unable to prepare your briefing right now. Please try again in a moment.',
        });
      }
    }
  } finally {
    if (!clientClosed) {
      sendSse(res, { type: 'done' });
    }
    if (!res.writableEnded) {
      res.end();
    }
  }
});

/* ---------- Interactive Canvas Inline Selection Rewrite ---------- */

app.post('/api/canvas/rewrite', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    title?: unknown;
    fullDocument?: unknown;
    selectedText?: unknown;
    instruction?: unknown;
  };

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : 'Untitled Canvas';
  const fullDocument =
    typeof body.fullDocument === 'string' ? body.fullDocument.slice(0, 24_000) : '';
  const selectedText =
    typeof body.selectedText === 'string' ? body.selectedText.trim().slice(0, 6_000) : '';
  const instruction =
    typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 400) : '';

  if (!selectedText || !instruction) {
    res.status(400).json({ error: 'Selected text and rewrite instruction are required.' });
    return;
  }
  const userApiKeys = extractUserKeys(req.body, req);
  if (!Object.values(userApiKeys).some(Boolean)) {
    res.status(400).json({ error: 'Connect an API key in Settings to refine text.' });
    return;
  }
  const ai = userApiKeys.gemini ? createGeminiClient(userApiKeys.gemini) : null;

  const prompt = [
    `Document title: ${title}`,
    `Rewrite instruction: ${instruction}`,
    '',
    'Selected passage to replace:',
    '<<<SELECTED>>>',
    selectedText,
    '<<<END_SELECTED>>>',
    '',
    'Surrounding document context (for tone, facts, and markdown formatting consistency):',
    fullDocument.slice(0, 6000),
    '',
    'Return ONLY the replacement text for the selected passage. Do NOT include any explanation, quotes, labels, or surrounding triple-backtick fences.',
  ].join('\n');

  const runRewrite = async (model: string): Promise<string> => {
    if (!ai) return '';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = await (ai.interactions.create as any)(
      {
        model,
        input: [{ type: 'user_input', content: [{ type: 'text', text: prompt }] }],
        generation_config: { thinking_level: 'minimal' },
        store: false,
      },
      { retries: { strategy: 'none' } }
    );
    return extractInteractionText(interaction)
      .trim()
      .replace(/^<<<SELECTED>>>\s*/i, '')
      .replace(/\s*<<<END_SELECTED>>>$/i, '')
      .trim();
  };

  try {
    let rewrittenText = ai ? await runRewrite('gemini-3.5-flash-lite').catch(() => '') : '';
    if (!rewrittenText && ai) {
      rewrittenText = await runRewrite('gemini-helium').catch(() => '');
    }
    if (!rewrittenText) {
      const fb = await runByokNonStreamingText({ userApiKeys, prompt });
      rewrittenText = (fb?.text || '')
        .trim()
        .replace(/^<<<SELECTED>>>\s*/i, '')
        .replace(/\s*<<<END_SELECTED>>>$/i, '')
        .trim();
    }
    if (!rewrittenText) {
      res.status(500).json({ error: 'No rewrite returned. Please try again.' });
      return;
    }
    res.json({ rewrittenText });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 500).json({
      error:
        status === 429
          ? 'Rate limit reached temporarily. Try again in a moment.'
          : 'Could not rewrite that passage right now.',
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8's /@vite/client still runs transport.connect() even when hmr/ws are false,
    // which throws "WebSocket closed without opened." behind the preview proxy.
    // Keep all exported helpers intact (updateStyle, removeStyle, createHotContext, etc.)
    // and only disable the unconditional WebSocket connect call.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* WebSocket HMR disabled in middleware mode */'
          )
          .replace(
            'throw new SendBeforeConnectError("send was called before connect");',
            'return;'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ONENU server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
