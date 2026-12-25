function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function isDuplicateFact(candidate: string, existingFacts: string[]): boolean {
  const cLower = candidate.toLowerCase().trim();
  const cTokens = tokenize(cLower);
  if (cTokens.size === 0) return true;

  for (const rawExisting of existingFacts) {
    const eLower = rawExisting.toLowerCase().trim();
    if (!eLower) continue;
    if (eLower === cLower || eLower.includes(cLower) || cLower.includes(eLower)) {
      return true;
    }
    const eTokens = tokenize(eLower);
    if (eTokens.size === 0) continue;
    let intersection = 0;
    for (const tok of cTokens) {
      if (eTokens.has(tok)) intersection++;
    }
    const union = cTokens.size + eTokens.size - intersection;
    if (union > 0 && intersection / union >= 0.65) {
      return true;
    }
  }
  return false;
}

function tidyClause(raw: string, maxLen = 140): string {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/^(?:that|and|so|because|since|actually|basically)\s+/i, '')
    .replace(/[.?!,;:\s]+$/, '')
    .trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  const trimmed = lastSpace > 80 ? cut.slice(0, lastSpace) : cut;
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1).trim()}`;
}

interface ExtractionRule {
  pattern: RegExp;
  format: (match: RegExpMatchArray) => string;
}

const RULES: ExtractionRule[] = [
  {
    pattern: /^(?:remember(?:\s+that)?|please\s+remember(?:\s+that)?|note\s+that|don'?t\s+forget(?:\s+that)?)\s+(.{8,180})$/i,
    format: (m) => tidyClause(m[1]),
  },
  {
    pattern: /^(?:i\s+am|i'm)\s+(?:currently\s+)?(working\s+on|building|creating|developing|designing|writing|studying|preparing\s+for|launching|researching|planning|teaching|managing)\s+(.{4,160})$/i,
    format: (m) => tidyClause(`${m[1]} ${m[2]}`),
  },
  {
    pattern: /^(?:we\s+are|we're)\s+(?:currently\s+)?(working\s+on|building|launching|preparing|planning)\s+(.{4,160})$/i,
    format: (m) => tidyClause(`${m[1]} ${m[2]}`),
  },
  {
    pattern: /^my\s+(?:current\s+|main\s+)?(project|goal|focus|priority|deadline|role|job|business|thesis|research)\s+is\s+(?:to\s+)?(.{4,160})$/i,
    format: (m) => {
      const label = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      return tidyClause(`${label}: ${m[2]}`);
    },
  },
  {
    pattern: /^(?:i\s+prefer|i\s+like\s+my\s+(?:answers|responses|notes|code)|please\s+always|always\s+use)\s+(.{6,160})$/i,
    format: (m) => tidyClause(`Preference: ${m[1]}`),
  },
  {
    pattern: /^(?:i\s+live\s+in|i'm\s+based\s+in|i\s+am\s+based\s+in)\s+([a-zA-Z0-9,\s-]{3,80})$/i,
    format: (m) => tidyClause(`Based in ${m[1]}`),
  },
  {
    pattern: /^(?:i\s+work\s+(?:as|at)|i'm\s+a|i\s+am\s+a)\s+([a-zA-Z0-9,\s&/-]{4,100})$/i,
    format: (m) => {
      const body = m[1].trim();
      if (/\b(?:tired|hungry|lost|confused|sad|happy|bored|late|ready|here|back|done|fine|good|okay|ok|sorry|sure)\b/i.test(body)) {
        return '';
      }
      return tidyClause(`Role: ${body}`);
    },
  },
  {
    pattern: /^(?:i\s+need\s+to|i\s+have\s+to|i\s+want\s+to)\s+(finish|complete|submit|ship|launch|prepare|deliver|present)\s+(.{4,160})$/i,
    format: (m) => tidyClause(`Goal: ${m[1]} ${m[2]}`),
  },
];

/**
 * Extracts concise, durable user facts (projects, roles, goals, deadlines, preferences)
 * from conversational messages without storing transient questions or noise.
 */
export function extractImplicitMemories(
  userText: string,
  existingFacts: string[]
): string[] {
  const cleaned = userText
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .trim();

  if (cleaned.length < 12) return [];

  const clauses = cleaned
    .split(/(?<=[.!\n])\s+|\s*;\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12 && s.length <= 240);

  const extracted: string[] = [];
  const comparisonPool = [...existingFacts];

  for (const clause of clauses) {
    if (clause.endsWith('?')) continue;
    if (/^(?:what|how|why|when|where|who|can|could|would|will|should|is|are|do|does|did)\b/i.test(clause)) {
      continue;
    }

    for (const rule of RULES) {
      const match = clause.match(rule.pattern);
      if (!match) continue;
      const fact = rule.format(match);
      if (!fact || fact.length < 10) continue;
      if (!isDuplicateFact(fact, comparisonPool)) {
        extracted.push(fact);
        comparisonPool.push(fact);
      }
      break;
    }

    if (extracted.length >= 2) break;
  }

  return extracted;
}
