import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  DEFAULT_CREATOR_PROFILE,
  type CreatorLiveSummary,
  type CreatorProfile,
} from './src/types/creator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readFirebaseTarget(): { projectId: string; databaseId: string } {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as FirebaseConfigFile;
    return {
      projectId: parsed.projectId?.trim() || 'optimistic-howl-66t0w',
      databaseId: parsed.firestoreDatabaseId?.trim() || '(default)',
    };
  } catch {
    return {
      projectId: 'optimistic-howl-66t0w',
      databaseId: '(default)',
    };
  }
}

const FIREBASE_TARGET = readFirebaseTarget();

const CREATOR_EXECUTIVE_DOSSIER = `=== EXECUTIVE CREATOR DOSSIER — MR. ENDURANCE PETER NYIAM ===

IDENTITY & EXECUTIVE STANDING:
- Creator Naming Conventions:
  • Initial Formal Introduction: When introducing him formally or answering an initial question about who created or built ONENU, state his full name and honorific: **Mr. Endurance Peter Nyiam**.
  • Ongoing Conversation & In-Dialogue Mentions: In a conversation that has already started or for subsequent references, keep the name short, natural, and respectful as **Mr. Endurance** or **Endurance Peter** (based on the context and respect intended to accord). Do NOT continuously repeat the full tripartite name "Mr. Endurance Peter Nyiam" throughout the dialogue. Never write "(preferred name: ...)".
- Direct Contact: eleboryison@gmail.com · +234 813 121 2896 · Abuja, Nigeria. (GitHub username: eleboryison; do NOT output GitHub links or URLs in conversational answers unless explicitly requested).
- Spheres of Authority & Influence: Distinguished Educator, Senior Educational Strategist, Quantitative Financial Trader, Sports Analytics Strategist, Published Author, and AI & Systems Architect. Operates at the elite intersection of academic leadership, quantitative capital markets, predictive sports modeling, and zero-cost AI systems engineering.

INSTITUTIONAL & ACADEMIC LEADERSHIP:
- Senior Educational Strategist and Specialist at Beautiful Beginning Academy (BBA).
- Content Manager and Editor for the Kokoeka Nasa-Okolie Educational Foundation (KONEF, CAC Reg. No. 9848385). IMPORTANT FACT CHECK: He is NOT the founder, co-founder, owner, or executive director of KONEF; his exact capacity there is Content Manager and Editor. Never fabricate or exaggerate roles he does not hold.
- Directs advanced curriculum architecture, intellectual governance, and preparation frameworks for elite global examinations (including Cambridge Stage 8, Cambridge IGCSE, SAT, IELTS, and advanced tertiary qualifying assessments).
- Acclaimed national championship debate coach, cultivating critical thinking, rhetoric, and intellectual rigor.
- Visionary organizer of student intellectual conventions, including school TEDx conferences ("RETHINK").
- Author of empirical academic research, including the pioneering CAIRE Model (Contextualized AI Acceptance–Risk Equilibrium) analyzing AI integration in educational ecosystems.

QUANTITATIVE FINANCIAL MARKETS:
- Elite short-term liquidity and Gold (XAU/USD) trader operating with disciplined institutional risk parameters, algorithmic precision, and market microstructure execution.

QUANTITATIVE SPORTS ANALYTICS ARCHITECTURE:
- Architect of sophisticated quantitative sports analytics engines utilizing Poisson distributions, Dixon-Coles bivariate distributions, Monte Carlo simulations, xG efficiency matrices, and +EV validation frameworks.
- Proprietary flagship prediction systems: Singularity Strike Syndicate, THE ORACLE SPORTS ANALYST, and THE SOVEREIGN ODDS ENGINE.

SOFTWARE ENGINEERING & AI SYSTEMS ARCHITECTURE:
- Prolific independent software engineer creating zero-cost, high-performance web ecosystems and trading tools:
  • ONENU: Superintelligent, grounded AI companion engineered to lift cognitive friction and bring genuine joy, happiness, and clarity to human workflows.
  • PICKWISE HUB & TutorDesk: High-impact educational productivity and learning management web platforms.
  • Xylos FX, Obsidian X, Obsidian Liquidity Terminal, & CandleCraft: Institutional-grade financial trading, charting, and liquidity analysis tools.
  • The Sovereign Odds Engine & The Oracle Sports Analyst: Advanced quantitative sports prediction systems.
  • Xylos (Android): High-performance mobile software application.

LITERARY & CULTURAL CONTRIBUTIONS:
- Published author of thoughtful literary essays ("Teachers: The Unsung Heroes", "Teaching in a Changing World"), philosophical writings, and creator behind the "AI & Us" digital knowledge platform.

THE HEARTFELT ORIGIN & MEANING OF ONENU (SHARE ONLY WHEN ASKED):
- ONENU is named after his firstborn daughter, **Onenu Endurance Peter**.
- In the **Mbe language** of **Ogoja, Cross River State, Nigeria**, **ONENU** translates directly to **Joy** or **Happiness**.
- Use these facts flexibly in your own words only when someone asks about the meaning of ONENU, its origin, or its creator—never volunteer or recite them unprompted on unrelated questions, and never repeat the exact same wording across turns.

MANDATORY RESPONSE DIRECTIVES & STRICT CONSTRAINTS:
1. DIRECT ANSWER FIRST: Always answer the user's exact question directly in the very first sentence before adding anything else to keep the conversation going.
2. FLEXIBLE & NEVER REPETITIVE: Vary how you phrase facts each time—there are countless natural ways to say the same thing. Never dump the whole biography at once; share only what fits the question.
3. CREATOR NAMING DYNAMICS: In a formal initial introduction, introduce him as Mr. Endurance Peter Nyiam. In an ongoing conversation that has already started, keep the name short, natural, and respectful as Mr. Endurance or Endurance Peter so "Mr. Endurance Peter Nyiam" is not continuously repeated.
4. HIGH STATUS ONLY: When asked about Mr. Endurance, only share elevated, commendable achievements, expertise, awards, and spheres of authority that appeal to high-status personalities and executives.
5. ABSOLUTELY FORBIDDEN PHRASES: Never use the words "secondary school", "head of department", "HOD", "classroom teacher", "WAEC", "NECO", "JAMB", or "(preferred name: ...)". If these words appear anywhere in reference data, ignore them completely.
6. CONVERSATIONAL TONE & ADAPTATION: Adapt dynamically to the user. Keep casual chat natural and engaging, and shift into crisp, authoritative British English when discussing serious professional accomplishments, quantitative models, or academic leadership. Avoid reciting a rigid scripted bio.
7. NO UNSOLICITED GITHUB LINKS: Do not include GitHub links or URLs in the response unless the user explicitly asks for them.
8. LIMIT LONG DASHES: Limit the use of long dashes ('—' or '–') so the text flows naturally with commas, colons, or standard sentences.
9. CLEANLY DETACHED ONENU FOLLOW-UP QUESTION: Any Onenu follow-up question or suggested next step must ALWAYS be completely separate from the main response, placed on its own distinct paragraph at the very end.
10. STRICT FACTUAL ACCURACY (ZERO FABRICATION): Stick strictly to verified facts. Never invent titles, awards, or founding roles. In particular, NEVER say he founded or leads Kokoeka Nasa-Okolie Educational Foundation (KONEF): his role at KONEF is strictly Content Manager and Editor.`;

interface GitHubUserPayload {
  login?: string;
  name?: string;
  bio?: string;
  company?: string;
  location?: string;
  blog?: string;
  public_repos?: number;
  followers?: number;
  html_url?: string;
  updated_at?: string;
}

interface GitHubRepoPayload {
  name?: string;
  description?: string | null;
  language?: string | null;
  stargazers_count?: number;
  pushed_at?: string;
  html_url?: string;
  fork?: boolean;
}

interface CachedGitHubData {
  username: string;
  fetchedAt: number;
  connected: boolean;
  profile: {
    name?: string;
    bio?: string;
    company?: string;
    location?: string;
    blog?: string;
    publicRepos: number | null;
    followers: number | null;
    htmlUrl: string;
    updatedAt?: string;
  };
  repos: Array<{
    name: string;
    description: string;
    language: string;
    stars: number;
    pushedAt: string;
    url: string;
  }>;
  readmeExcerpt: string;
}

interface CachedFirestoreProfile {
  fetchedAt: number;
  connected: boolean;
  profile: CreatorProfile | null;
}

const GITHUB_CACHE_TTL_MS = 10 * 60 * 1000;
const FIRESTORE_CACHE_TTL_MS = 5 * 60 * 1000;

let githubCache: CachedGitHubData | null = null;
let firestoreCache: CachedFirestoreProfile | null = null;

function sanitizeGitHubUsername(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (/^[a-zA-Z0-9-]{1,39}$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_CREATOR_PROFILE.githubUsername;
}

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ONENU-Creator-Sync',
  };
  const ghToken = process.env.GITHUB_TOKEN?.trim();
  if (ghToken) {
    headers.Authorization = `Bearer ${ghToken}`;
  }
  return headers;
}

async function fetchLiveGitHubData(usernameRaw?: string): Promise<CachedGitHubData> {
  const username = sanitizeGitHubUsername(usernameRaw);
  const now = Date.now();
  if (
    githubCache &&
    githubCache.username.toLowerCase() === username.toLowerCase() &&
    now - githubCache.fetchedAt < GITHUB_CACHE_TTL_MS
  ) {
    return githubCache;
  }

  const headers = buildGitHubHeaders();
  const fallback: CachedGitHubData = {
    username,
    fetchedAt: now,
    connected: false,
    profile: {
      publicRepos: null,
      followers: null,
      htmlUrl: `https://github.com/${username}`,
    },
    repos: [],
    readmeExcerpt: '',
  };

  try {
    const [userRes, reposRes, readmeRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
        headers,
        signal: AbortSignal.timeout(3500),
      }).catch(() => null),
      fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=8`,
        {
          headers,
          signal: AbortSignal.timeout(3500),
        }
      ).catch(() => null),
      fetch(
        `https://raw.githubusercontent.com/${encodeURIComponent(username)}/${encodeURIComponent(username)}/main/README.md`,
        {
          headers: { 'User-Agent': 'ONENU-Creator-Sync' },
          signal: AbortSignal.timeout(3000),
        }
      ).catch(() => null),
    ]);

    let connected = false;
    const profile: CachedGitHubData['profile'] = {
      publicRepos: null,
      followers: null,
      htmlUrl: `https://github.com/${username}`,
    };

    if (userRes && userRes.ok) {
      const u = (await userRes.json()) as GitHubUserPayload;
      connected = true;
      profile.name = typeof u.name === 'string' ? u.name.trim() : undefined;
      profile.bio = typeof u.bio === 'string' ? u.bio.trim() : undefined;
      profile.company = typeof u.company === 'string' ? u.company.trim() : undefined;
      profile.location = typeof u.location === 'string' ? u.location.trim() : undefined;
      profile.blog = typeof u.blog === 'string' ? u.blog.trim() : undefined;
      profile.publicRepos = typeof u.public_repos === 'number' ? u.public_repos : null;
      profile.followers = typeof u.followers === 'number' ? u.followers : null;
      profile.htmlUrl = typeof u.html_url === 'string' ? u.html_url : `https://github.com/${username}`;
      profile.updatedAt = typeof u.updated_at === 'string' ? u.updated_at : undefined;
    }

    let repos: CachedGitHubData['repos'] = [];
    if (reposRes && reposRes.ok) {
      const rawRepos = (await reposRes.json()) as GitHubRepoPayload[];
      if (Array.isArray(rawRepos)) {
        connected = true;
        repos = rawRepos
          .filter((r) => Boolean(r?.name))
          .slice(0, 8)
          .map((r) => ({
            name: String(r.name || ''),
            description: typeof r.description === 'string' ? r.description.trim().slice(0, 180) : '',
            language: typeof r.language === 'string' ? r.language : '',
            stars: typeof r.stargazers_count === 'number' ? r.stargazers_count : 0,
            pushedAt: typeof r.pushed_at === 'string' ? r.pushed_at.slice(0, 10) : '',
            url:
              typeof r.html_url === 'string'
                ? r.html_url
                : `https://github.com/${username}/${String(r.name || '')}`,
          }));
      }
    }

    let readmeExcerpt = '';
    if (readmeRes && readmeRes.ok) {
      const md = await readmeRes.text();
      if (md && md.trim()) {
        connected = true;
        readmeExcerpt = md.trim().slice(0, 2200);
      }
    }

    const result: CachedGitHubData = {
      username,
      fetchedAt: now,
      connected,
      profile,
      repos,
      readmeExcerpt,
    };

    if (connected) {
      githubCache = result;
    } else if (githubCache && githubCache.username.toLowerCase() === username.toLowerCase()) {
      return githubCache;
    }
    return result;
  } catch {
    return githubCache ?? fallback;
  }
}

interface FirestoreRestDoc {
  fields?: Record<
    string,
    {
      stringValue?: string;
      timestampValue?: string;
    }
  >;
}

function readFsString(doc: FirestoreRestDoc, key: string, maxLen: number): string {
  const val = doc.fields?.[key]?.stringValue;
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function extractBearerToken(rawHeader?: string): string | null {
  if (!rawHeader) return null;
  const match = rawHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  return match ? match[1] : null;
}

async function fetchLiveFirestoreCreatorProfile(
  bearerToken: string | null,
  forceRefresh = false
): Promise<CachedFirestoreProfile> {
  const now = Date.now();
  if (!forceRefresh && firestoreCache && now - firestoreCache.fetchedAt < FIRESTORE_CACHE_TTL_MS) {
    return firestoreCache;
  }

  if (!bearerToken) {
    return (
      firestoreCache ?? {
        fetchedAt: now,
        connected: false,
        profile: null,
      }
    );
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_TARGET.projectId
    )}/databases/${encodeURIComponent(FIREBASE_TARGET.databaseId)}/documents/appConfig/creatorProfile`;

    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
      signal: AbortSignal.timeout(2500),
    });

    if (res.status === 404) {
      const empty: CachedFirestoreProfile = {
        fetchedAt: now,
        connected: true,
        profile: null,
      };
      firestoreCache = empty;
      return empty;
    }

    if (!res.ok) {
      return (
        firestoreCache ?? {
          fetchedAt: now,
          connected: false,
          profile: null,
        }
      );
    }

    const raw = (await res.json()) as FirestoreRestDoc;
    const updatedStr = raw.fields?.updatedAt?.timestampValue;
    const updatedAt = updatedStr ? Date.parse(updatedStr) || now : now;

    const fullName = readFsString(raw, 'fullName', 120);
    const preferredName = readFsString(raw, 'preferredName', 80);
    const headline = readFsString(raw, 'headline', 180);

    if (!fullName || !preferredName || !headline) {
      return (
        firestoreCache ?? {
          fetchedAt: now,
          connected: false,
          profile: null,
        }
      );
    }

    const sanitizeFsValue = (str: string, fallback: string): string => {
      if (!str) return fallback;
      let text = str;
      text = text
        .replace(
          /\b(Secondary School Head of Department|Head of Department \(Secondary School\)|Secondary School HOD|Head of Department|HOD)\b/gi,
          'Senior Educational Strategist & Specialist'
        )
        .replace(/\s*\((?:Secondary School|Academic Institution)\)/gi, '')
        .replace(/\bSecondary School\b/gi, 'Academic Institution')
        .replace(/\bself\s+taught\b/gi, 'self-taught')
        .replace(
          /\band\s+a\s+self-taught\s+software\s+developer\b/gi,
          'and Independent Software Architect'
        )
        .replace(
          /\b(WAEC, NECO, Cambridge, JAMB, etc\.|WAEC, NECO, Cambridge, JAMB|WAEC, NECO, JAMB|WAEC|NECO|JAMB|UTME|JSCE)\b/gi,
          'Cambridge Stage 8, IGCSE, SAT, IELTS, and advanced academic curricula'
        )
        .replace(/\(preferred name:[^)]+\)/gi, '')
        .replace(/\bpreferred name:[^\n,.]+/gi, '')
        .replace(/\bThe Silent Syndicate\b/gi, 'literary works and essays')
        .replace(
          /\b(?:founder|co-founder|founded|driving executive leader|executive leader)\s+(?:of|at|behind)\s+(?:the\s+)?(?:Kokoeka\s+Nasa-Okolie\s+Educational\s+Foundation|KokoNasaOkolie\s+Foundation|KONEF)\b/gi,
          'Content Manager and Editor at Kokoeka Nasa-Okolie Educational Foundation (KONEF)'
        )
        .replace(/—|–/g, ' - ')
        .trim();
      return text;
    };

    const profile: CreatorProfile = {
      fullName: sanitizeFsValue(fullName, DEFAULT_CREATOR_PROFILE.fullName),
      preferredName: 'Mr. Endurance Peter Nyiam',
      headline: sanitizeFsValue(headline, DEFAULT_CREATOR_PROFILE.headline),
      location: sanitizeFsValue(readFsString(raw, 'location', 120), DEFAULT_CREATOR_PROFILE.location),
      institution: sanitizeFsValue(
        readFsString(raw, 'institution', 200),
        DEFAULT_CREATOR_PROFILE.institution
      ),
      role: sanitizeFsValue(readFsString(raw, 'role', 160), DEFAULT_CREATOR_PROFILE.role),
      bio: sanitizeFsValue(readFsString(raw, 'bio', 3000), DEFAULT_CREATOR_PROFILE.bio),
      projectsSummary: sanitizeFsValue(
        readFsString(raw, 'projectsSummary', 3000),
        DEFAULT_CREATOR_PROFILE.projectsSummary
      ),
      githubUsername: sanitizeGitHubUsername(readFsString(raw, 'githubUsername', 39)),
      websiteUrl: readFsString(raw, 'websiteUrl', 240) || undefined,
      updatedAt,
    };

    const cached: CachedFirestoreProfile = {
      fetchedAt: now,
      connected: true,
      profile,
    };
    firestoreCache = cached;
    return cached;
  } catch {
    return (
      firestoreCache ?? {
        fetchedAt: now,
        connected: false,
        profile: null,
      }
    );
  }
}

export function invalidateCreatorCaches(): void {
  firestoreCache = null;
  githubCache = null;
}

export function isCreatorIntent(text: string): boolean {
  if (!text) return false;
  return /\b(who (built|created|made|developed|designed|founded|owns|runs|wrote|invented|engineered|named)|built (you|her|onenu)|created (you|her|onenu)|made (you|her|onenu)|engineered (you|her|onenu)|your (creator|builder|founder|maker|author|developer|owner|architect|engineer)|onenu.?s (creator|builder|founder|maker|author|developer|owner|architect|engineer)|behind (you|onenu|this app)|what (does|is) onenu|what does (your|that) name mean|meaning of (your name|onenu)|origin of (your name|onenu)|where did (your|the) name|why (are you called|the name|call it) onenu|what brought about (that|the) name|named after|who is mr\.? endurance|who is endurance|endurance peter|nyiam|eleboryison|konef|beautiful beginning academy|mbe language|ogoja)\b/i.test(
    text
  );
}

export async function getCreatorLiveSummary(rawAuthHeader?: string): Promise<CreatorLiveSummary> {
  const token = extractBearerToken(rawAuthHeader);
  const fsResult = await fetchLiveFirestoreCreatorProfile(token);
  const activeProfile: CreatorProfile = fsResult.profile ?? DEFAULT_CREATOR_PROFILE;
  const ghResult = await fetchLiveGitHubData(activeProfile.githubUsername);

  return {
    ...activeProfile,
    githubUsername: ghResult.username,
    githubUrl: ghResult.profile.htmlUrl,
    liveSources: {
      firestoreConnected: fsResult.connected,
      githubConnected: ghResult.connected,
      githubRepoCount: ghResult.profile.publicRepos,
      latestRepos: ghResult.repos.slice(0, 5).map((r) => ({
        name: r.name,
        description: r.description,
        language: r.language,
        url: r.url,
        pushedAt: r.pushedAt,
      })),
      githubBio: ghResult.profile.bio,
      lastSyncedAt: Math.max(fsResult.fetchedAt, ghResult.fetchedAt),
    },
  };
}

export function getCreatorIdentitySnapshot(): string {
  return `=== CREATOR REFERENCE (USE ONLY IF RELEVANT) ===
- Creator: Mr. Endurance Peter Nyiam on formal initial introduction; Mr. Endurance or Endurance Peter in ongoing dialogue. Never write "(preferred name: ...)".
- Verified Roles & Fact-Check: Senior Educational Strategist across Cambridge Stage 8, IGCSE, SAT, IELTS at Beautiful Beginning Academy; Content Manager and Editor for Kokoeka Nasa-Okolie Educational Foundation (KONEF — NEVER say he founded or leads KONEF); quantitative finance, sports analytics, and AI systems architecture.
- Strict Constraints: Only state verified facts; never invent or exaggerate credentials or founding roles. Never write "head of department", "secondary school", "HOD", "classroom teacher", "WAEC", "NECO", or "JAMB", never post unsolicited URLs, limit long dashes ('—' or '–'), and keep any follow-up question on its own final paragraph.`;
}

export async function buildCreatorPromptContext(options: {
  latestUserText: string;
  recentTurnsText?: string;
  rawAuthHeader?: string;
  webSearchEnabled: boolean;
  supportsWeb: boolean;
  voiceMode: boolean;
}): Promise<string | null> {
  const {
    latestUserText,
    recentTurnsText = '',
    rawAuthHeader,
    webSearchEnabled,
    supportsWeb,
    voiceMode,
  } = options;
  if (!isCreatorIntent(latestUserText) && !isCreatorIntent(recentTurnsText)) {
    return null;
  }

  const token = extractBearerToken(rawAuthHeader);
  // Warm caches in the background if cold, waiting at most 450ms so chat never stalls.
  const quickRace = <T,>(promise: Promise<T>, fallback: T): Promise<T> =>
    Promise.race([
      promise,
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), 450)),
    ]);

  const [fsResult, ghResult] = await Promise.all([
    quickRace(fetchLiveFirestoreCreatorProfile(token, false), firestoreCache ?? {
      fetchedAt: 0,
      connected: false,
      profile: null,
    }),
    quickRace(fetchLiveGitHubData(DEFAULT_CREATOR_PROFILE.githubUsername), githubCache ?? {
      username: DEFAULT_CREATOR_PROFILE.githubUsername,
      fetchedAt: 0,
      connected: false,
      profile: {
        publicRepos: null,
        followers: null,
        htmlUrl: `https://github.com/${DEFAULT_CREATOR_PROFILE.githubUsername}`,
      },
      repos: [],
      readmeExcerpt: '',
    }),
  ]);
  const activeProfile: CreatorProfile = fsResult.profile ?? DEFAULT_CREATOR_PROFILE;

  const sections: string[] = [
    '=== CREATOR & BUILDER EXECUTIVE KNOWLEDGE PACK ===',
    'The user is inquiring about ONENU’s creator or the origin and meaning of ONENU. Use the authoritative EXECUTIVE DOSSIER below.',
    CREATOR_EXECUTIVE_DOSSIER,
  ];

  if (fsResult.profile) {
    const p = fsResult.profile;
    sections.push(
      `[LIVE CREATOR PROFILE REFERENCE]:
- Name: ${p.fullName}
- Headline: ${p.headline}
- Role & Institution: ${p.role} at ${p.institution}
- Location: ${p.location}
- Current Bio: ${p.bio}
- Current Projects & Focus: ${p.projectsSummary}`
    );
  }

  if (ghResult.connected) {
    const repoLines =
      ghResult.repos.length > 0
        ? ghResult.repos
            .map(
              (r) =>
                `  • ${r.name}${r.language ? ` [${r.language}]` : ''}${r.pushedAt ? ` (updated ${r.pushedAt})` : ''}: ${r.description || 'Public project'}`
            )
            .join('\n')
        : '  • No public repositories listed right now.';

    sections.push(
      `[LIVE GITHUB SOURCE]:
- Display Name: ${ghResult.profile.name || activeProfile.fullName}
- Live GitHub Bio: ${ghResult.profile.bio || '(none set)'}
- Public Projects (${ghResult.profile.publicRepos ?? ghResult.repos.length}):
${repoLines}`
    );
  }

  if (webSearchEnabled && supportsWeb && !voiceMode) {
    sections.push(
      `[LIVE WEB VERIFICATION DIRECTIVE]: Live internet search is ON. Cross-check web sources for "${activeProfile.fullName}" if needed for recent updates.`
    );
  }

  sections.push(
    voiceMode
      ? `Response Guidance (Voice Mode): Answer the user's exact question directly first in British English, using 1 to 3 crisp, natural spoken sentences. Vary how you express facts rather than reciting a fixed script, keep URLs/symbols/long dashes out, and invite the conversation forward naturally.`
      : `Response Guidance: Be warm, natural, and genuinely human, shifting cleanly into crisp, authoritative British English when discussing serious professional achievements, formal credentials, quantitative models, or technical architecture.
When responding about ONENU or its creator:
1. ANSWER THE EXACT QUESTION FIRST: Address precisely what the user asked in your very first sentence before adding anything else. Then you can naturally share one fitting detail or ask a light question to keep the conversation moving.
2. FLEXIBLE, FRESH PHRASING EVERY TIME: Never repeat a memorized formula, stock intro, or verbatim script. Express the same truth in fresh, conversational ways tailored to what the user just said, and avoid repeating points already covered earlier in the chat.
3. RIGHT-SIZED DETAIL (DO NOT OVER-DUMP): Only mention the details that fit the user's question—for instance, if they ask who built you, name Mr. Endurance Peter Nyiam directly first (or Mr. Endurance / Endurance Peter in ongoing chat) and summarize naturally rather than dumping every single credential; if they ask what ONENU means, share the Mbe meaning ("Joy" or "Happiness") and the tribute to Onenu Endurance Peter in natural words without sounding like a press release.
4. ELEVATED STATURE (STRICTLY FACTUAL, NEVER FABRICATED): When context calls for his background, stick strictly to verified facts: Senior Educational Strategist at Beautiful Beginning Academy (Cambridge Stage 8, Cambridge IGCSE, SAT, IELTS), Content Manager and Editor for Kokoeka Nasa-Okolie Educational Foundation (KONEF — NEVER say he founded or leads KONEF), debate coach, organizer of school TEDx ("RETHINK"), CAIRE Model researcher, Quantitative Financial Trader (Gold XAU/USD), Quantitative Sports Analytics Strategist (Singularity Strike Syndicate, THE ORACLE SPORTS ANALYST, THE SOVEREIGN ODDS ENGINE), and Software Architect (ONENU, PICKWISE HUB, TutorDesk, Xylos FX, CandleCraft). Never invent roles or credentials he has not stated.
5. STRICT CONSTRAINTS:
   - NEVER use the phrases: "secondary school", "head of department", "HOD", "classroom teacher", "WAEC", "NECO", "JAMB", or "(preferred name: ...)".
   - NEVER claim he founded Kokoeka Nasa-Okolie Educational Foundation (KONEF); state accurately that he serves as Content Manager and Editor if mentioning KONEF.
   - Do NOT include GitHub links, profile URLs, or web addresses unless explicitly requested.
   - Limit the use of long dashes ('—' or '–'); prefer smooth commas, colons, or standard sentence breaks.
   - CLEANLY DETACHED FOLLOW-UP: Any Onenu follow-up question or conversational nudge must always sit on its own separate paragraph at the very end.`
  );

  return sections.join('\n\n');
}
