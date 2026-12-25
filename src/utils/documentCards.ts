export type MessageSegment =
  | { kind: 'markdown'; content: string }
  | { kind: 'document'; docType: string; content: string; isStreamingOpen?: boolean };

const COMPLETE_DOC_BLOCK_RX = /\[\[ONENU_DOC:\s*([^\]]+?)\s*\]\]\s*\n?([\s\S]*?)\n?\s*\[\[\/ONENU_DOC\]\]/gi;
const OPEN_DOC_TAG_RX = /\[\[ONENU_DOC:\s*([^\]]+?)\s*\]\]\s*\n?([\s\S]*)$/i;
const TRAILING_PARTIAL_OPEN_TAG_RX = /\n?\[{1,2}(?:O(?:N(?:E(?:N(?:U(?:_(?:D(?:O(?:C(?::[^\]]*)?)?)?)?)?)?)?)?)?)?$/;
const TRAILING_PARTIAL_CLOSE_TAG_RX = /\n?\[{1,2}(?:\/(?:O(?:N(?:E(?:N(?:U(?:_(?:D(?:O(?:C(?:\]{0,2})?)?)?)?)?)?)?)?)?)?)?$/;

const DOC_TYPE_LABELS: Array<{ rx: RegExp; label: string }> = [
  { rx: /\b(informal|friendly|personal)\s+letter\b/i, label: 'Informal Letter' },
  { rx: /\b(formal|application|cover|complaint|recommendation|resignation|official|business)\s+letter\b/i, label: 'Formal Letter' },
  { rx: /\bemail|e-mail\b/i, label: 'Email Draft' },
  { rx: /\bmemo|memorandum\b/i, label: 'Memo' },
  { rx: /\bproposal\b/i, label: 'Proposal' },
  { rx: /\breport\b/i, label: 'Report' },
  { rx: /\bessay|composition\b/i, label: 'Essay' },
  { rx: /\bspeech|valedictory|keynote|toast|welcome\s+address|closing\s+remarks\b/i, label: 'Speech' },
  { rx: /\blesson\s+(?:note|plan)|teaching\s+note\b/i, label: 'Lesson Note' },
  { rx: /\bletter\b/i, label: 'Formal Letter' },
];

export function normalizeDocumentLabel(rawLabel: string): string {
  const cleaned = rawLabel.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Document';
  for (const { rx, label } of DOC_TYPE_LABELS) {
    if (rx.test(cleaned)) return label;
  }
  return cleaned.slice(0, 42);
}

/**
 * Removes [[ONENU_DOC: ...]] and [[/ONENU_DOC]] wrapper tags (including partial
 * streaming chunks) while keeping the actual document text intact.
 */
export function stripDocumentCardMarkers(text: string): string {
  if (!text) return '';
  return text
    .replace(/\[\[ONENU_DOC:\s*[^\]]*?\]\]\s*\n?/gi, '')
    .replace(/\n?\s*\[\[\/ONENU_DOC\]\]/gi, '')
    .replace(TRAILING_PARTIAL_OPEN_TAG_RX, '')
    .replace(TRAILING_PARTIAL_CLOSE_TAG_RX, '')
    .trim();
}

function detectRequestedDocType(userText: string): string | null {
  if (!userText.trim()) return null;
  const low = userText.toLowerCase();
  const asksToWrite =
    /\b(write|draft|compose|prepare|create|craft|pen|give me|help me write|turn (?:this|it) into|rewrite|revise|polish|format)\b/i.test(
      low
    ) || /^(?:formal letter|informal letter|cover letter|email|memo|proposal|report|essay|speech|lesson note)\b/i.test(low.trim());
  if (!asksToWrite) return null;

  for (const { rx, label } of DOC_TYPE_LABELS) {
    if (rx.test(low)) return label;
  }
  return null;
}

const CONVERSATIONAL_INTRO_RX =
  /^(?:here(?:'s| is| are)|certainly|sure|of course|below is|i(?:'ve| have) (?:drafted|written|prepared|put together)|try this|you can use|let me write|here you go)\b/i;

const CONVERSATIONAL_OUTRO_RX =
  /^(?:would you|do you|should i|shall i|want me|care to|could i|could you|can i|can we|let me know|feel free|hope this helps|if you(?:'d| would) like|just tell me|ready if you)\b/i;

const MEMO_HEADER_RX = /^(?:\*\*)?(?:TO|FROM|DATE|SUBJECT|RE):(?:\*\*)?\s+\S/i;
const EMAIL_SUBJECT_RX = /^(?:\*\*)?(?:Subject|Re|Ref):(?:\*\*)?\s+\S/i;
const EMAIL_ENVELOPE_RX = /^(?:\*\*)?(?:To|From|Cc|Bcc|Reply-To):(?:\*\*)?\s+\S/i;
const DATE_LINE_RX =
  /^(?:\*\*)?(?:Date\s*:\s*)?(?:(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+\d{4})|(?:(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})|(?:\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4})|(?:\[(?:Insert\s+|Today'?s\s+)?Date(?:\s*[^\]]{0,20})?\]))(?:\*\*)?\.?$/i;
const SALUTATION_RX =
  /^(?:\*\*)?(?:Dear\s+(?:[^.!?\n]{1,60}[,:]|(?:Sir\/Madam|Sir\s+or\s+Madam|friend|friends|all|team|everyone|[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3}))|To\s+Whom\s+It\s+May\s+Concern[,:]?|Hi\s+[A-Z][^,\n:]{0,30}[,:]?|Hello\s+[A-Z][^,\n:]{0,30}[,:]?|Ladies\s+and\s+gentlemen[,:]?)(?:\*\*)?$/i;
const SIGN_OFF_RX =
  /^(?:\*\*)?(?:Yours\s+(?:sincerely|faithfully|truly|respectfully)|Sincerely(?:\s+yours)?|Warm\s+(?:regards|wishes)|Kind\s+regards|Best\s+(?:regards|wishes)|Regards|Cordially|Respectfully(?:\s+yours)?|With\s+(?:love|gratitude|appreciation|warm\s+regards)|Thanks(?:\s+and\s+regards)?|Thank\s+you|Best|Warmly|Cheers)[,.!]?(?:\*\*)?$/i;

function isStructuralProseEnd(line: string): boolean {
  const t = line.trim();
  return (
    t.length >= 55 &&
    /[.!?]["”’']?\s*$/.test(t) &&
    !/^(?:#|>|\s*[-*•]|\s*\d+[.)]|\||```|\$\$)/.test(t)
  );
}

function isPlainBodyStart(line: string): boolean {
  const t = line.trim();
  return (
    t.length >= 16 &&
    /^[A-Z0-9"“‘'[*_]/.test(t) &&
    !/^(?:#|>|\s*[-*•]|\s*\d+[.)]|\||```|\$\$)/.test(t) &&
    !SIGN_OFF_RX.test(t) &&
    !SALUTATION_RX.test(t) &&
    !EMAIL_SUBJECT_RX.test(t) &&
    !EMAIL_ENVELOPE_RX.test(t) &&
    !DATE_LINE_RX.test(t)
  );
}

/**
 * Guarantees standard blank-line spacing inside standalone letters, emails, and
 * essays/speeches so header blocks, dates, salutations, body paragraphs, and
 * closings never collapse into tight single-spaced lines.
 */
export function formatDocumentCardContent(rawContent: string, docType: string): string {
  const normalized = rawContent.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  const isLetterOrEmail = /letter|email|memo/i.test(docType);
  const inputLines = normalized.split('\n');
  const out: string[] = [];
  let inFence = false;
  let seenSalutation = false;
  let seenSignOff = false;

  const isBlank = (l: string) => l.trim() === '';
  const pushBlankIfNeeded = () => {
    if (out.length > 0 && !isBlank(out[out.length - 1])) {
      out.push('');
    }
  };

  for (let i = 0; i < inputLines.length; i++) {
    const line = inputLines[i];
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    if (isBlank(line)) {
      // Preserve single clean blank-line paragraph break; collapse 3+ newlines
      if (out.length > 0 && !isBlank(out[out.length - 1])) {
        out.push('');
      }
      continue;
    }

    const prevNonEmpty = [...out].reverse().find((l) => !isBlank(l)) ?? '';
    const prevWasBlank = out.length > 0 && isBlank(out[out.length - 1]);
    const nextLine = inputLines[i + 1] ?? '';
    const nextTrimmed = nextLine.trim();

    if (isLetterOrEmail) {
      // 1. Date line in top header (before body/salutation): blank line before & after
      if (
        !seenSalutation &&
        !seenSignOff &&
        i < 16 &&
        DATE_LINE_RX.test(trimmed) &&
        !EMAIL_ENVELOPE_RX.test(prevNonEmpty.trim())
      ) {
        pushBlankIfNeeded();
        out.push(line);
        if (nextTrimmed && !isBlank(nextLine)) {
          out.push('');
        }
        continue;
      }

      // 2. Subject / Re line: blank line before (if after Salutation or non-header) and always blank line after
      if (EMAIL_SUBJECT_RX.test(trimmed) && !seenSignOff) {
        if (SALUTATION_RX.test(prevNonEmpty.trim()) || !EMAIL_ENVELOPE_RX.test(prevNonEmpty.trim())) {
          pushBlankIfNeeded();
        }
        out.push(line);
        if (nextTrimmed && !isBlank(nextLine) && !EMAIL_ENVELOPE_RX.test(nextTrimmed)) {
          out.push('');
        }
        continue;
      }

      // 3. Salutation ("Dear Marcus,"): blank line before & after
      if (SALUTATION_RX.test(trimmed) && !seenSignOff) {
        seenSalutation = true;
        pushBlankIfNeeded();
        out.push(line);
        if (nextTrimmed && !isBlank(nextLine)) {
          out.push('');
        }
        continue;
      }

      // 4. Closing / Sign-off ("Warm wishes," + Name): blank line before, keep Name grouped below
      if (SIGN_OFF_RX.test(trimmed)) {
        seenSignOff = true;
        pushBlankIfNeeded();
        out.push(line);
        continue;
      }
    } else if (/speech/i.test(docType)) {
      if (SALUTATION_RX.test(trimmed) && !seenSignOff) {
        seenSalutation = true;
        pushBlankIfNeeded();
        out.push(line);
        if (nextTrimmed && !isBlank(nextLine)) {
          out.push('');
        }
        continue;
      }
    }

    // 5. Separate adjacent full prose paragraphs in body if the model omitted a blank line
    if (
      !seenSignOff &&
      (seenSalutation || !isLetterOrEmail) &&
      !prevWasBlank &&
      prevNonEmpty &&
      isStructuralProseEnd(prevNonEmpty) &&
      isPlainBodyStart(line)
    ) {
      pushBlankIfNeeded();
    }

    out.push(line);
  }

  return out.join('\n').trim();
}

function trimEdgeDividers(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && (lines[start].trim() === '' || /^(-{3,}|\*{3,}|_{3,})$/.test(lines[start].trim()))) {
    start++;
  }
  while (end > start && (lines[end - 1].trim() === '' || /^(-{3,}|\*{3,}|_{3,})$/.test(lines[end - 1].trim()))) {
    end--;
  }
  return lines.slice(start, end);
}

/**
 * Splits a standalone piece of writing into leading intro, Document Card, and
 * trailing conversational commentary even when a BYOK model omits explicit
 * [[ONENU_DOC:...]] tags.
 */
function heuristicSplitDocument(
  rawText: string,
  previousUserText: string
): MessageSegment[] | null {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized || normalized.split(/\s+/).length < 36) return null;
  if (normalized.includes('```onenu-visual')) return null;
  if (/\$\$|\\\[|\\begin\{(?:aligned|align\*?|equation\*?|gather\*?|cases)\}/.test(normalized)) {
    return null;
  }

  const lines = normalized.split('\n');
  const requestedType = detectRequestedDocType(previousUserText);

  const hasMemoHeaders =
    lines.slice(0, 14).filter((l) => MEMO_HEADER_RX.test(l.trim())).length >= 2;
  const subjectIdx = lines.findIndex((l) => EMAIL_SUBJECT_RX.test(l.trim()));
  const salutationIdx = lines.findIndex((l) => SALUTATION_RX.test(l.trim()));
  const signOffIdx = lines.findIndex((l) => SIGN_OFF_RX.test(l.trim()));
  const firstHeadingIdx = lines.findIndex((l) => /^#{1,3}\s+\S/.test(l.trim()));

  let inferredType: string | null = null;
  if (hasMemoHeaders) {
    inferredType = 'Memo';
  } else if (subjectIdx !== -1 && (signOffIdx > subjectIdx || salutationIdx > subjectIdx || requestedType === 'Email Draft')) {
    inferredType = 'Email Draft';
  } else if (salutationIdx !== -1 && signOffIdx > salutationIdx) {
    inferredType =
      requestedType === 'Email Draft' ||
      requestedType === 'Formal Letter' ||
      requestedType === 'Informal Letter'
        ? requestedType
        : /\b(yours\s+(?:faithfully|sincerely)|dear\s+(?:sir|madam|hiring|admissions|director))/i.test(
              normalized
            )
          ? 'Formal Letter'
          : 'Informal Letter';
  } else if (requestedType) {
    const wordCount = normalized.split(/\s+/).length;
    if (wordCount >= 65 && (firstHeadingIdx !== -1 || lines.filter((l) => l.trim() === '').length >= 2)) {
      inferredType = requestedType;
    }
  }

  if (!inferredType) return null;

  // Determine where the document starts (separating brief conversational intro above)
  let docStart = 0;

  // If the first paragraph looks like ONENU talking ("Here's a draft:", etc.), keep it outside
  const firstBlankIdx = lines.findIndex((l) => l.trim() === '');
  if (firstBlankIdx > 0 && firstBlankIdx <= 4) {
    const firstPara = lines.slice(0, firstBlankIdx).join(' ').trim();
    const looksLikeIntro =
      firstPara.length <= 220 &&
      !MEMO_HEADER_RX.test(firstPara) &&
      !EMAIL_SUBJECT_RX.test(firstPara) &&
      !SALUTATION_RX.test(firstPara) &&
      !/^#{1,3}\s+/.test(firstPara) &&
      (CONVERSATIONAL_INTRO_RX.test(firstPara) || /:\s*$/.test(firstPara));
    if (looksLikeIntro) {
      docStart = firstBlankIdx + 1;
      while (
        docStart < lines.length &&
        (lines[docStart].trim() === '' || /^(-{3,}|\*{3,}|_{3,})$/.test(lines[docStart].trim()))
      ) {
        docStart++;
      }
    }
  }

  if (docStart === 0) {
    if (subjectIdx > 0 && subjectIdx <= 6 && !lines.slice(0, subjectIdx).some((l) => MEMO_HEADER_RX.test(l.trim()))) {
      const before = lines.slice(0, subjectIdx).join(' ').trim();
      if (before.length <= 220) docStart = subjectIdx;
    } else if (hasMemoHeaders) {
      const firstMemoIdx = lines.findIndex((l) => MEMO_HEADER_RX.test(l.trim()));
      if (firstMemoIdx > 0 && firstMemoIdx <= 5) docStart = firstMemoIdx;
    } else if (
      firstHeadingIdx > 0 &&
      firstHeadingIdx <= 5 &&
      lines.slice(0, firstHeadingIdx).join(' ').trim().length <= 220
    ) {
      docStart = firstHeadingIdx;
    } else if (
      salutationIdx > 0 &&
      salutationIdx <= 3 &&
      CONVERSATIONAL_INTRO_RX.test(lines[0].trim()) &&
      lines.slice(0, salutationIdx).join(' ').trim().length <= 160
    ) {
      docStart = salutationIdx;
    }
  }

  // Determine where the document ends (separating trailing follow-up question or outro below)
  let docEnd = lines.length;
  const lastNonEmpty = [...lines].reverse().findIndex((l) => l.trim() !== '');
  if (lastNonEmpty !== -1) {
    const lastLineIdx = lines.length - 1 - lastNonEmpty;
    let paraStart = lastLineIdx;
    while (paraStart > docStart && lines[paraStart - 1].trim() !== '') {
      paraStart--;
    }
    if (paraStart > docStart + 2) {
      const lastPara = lines.slice(paraStart, lastLineIdx + 1).join(' ').trim();
      const afterSignOff = signOffIdx !== -1 && paraStart > signOffIdx + 1;
      const precededByDivider =
        paraStart >= 2 && /^(-{3,}|\*{3,}|_{3,})$/.test(lines[paraStart - 2].trim());
      const looksLikeOutro =
        lastPara.length <= 260 &&
        !SIGN_OFF_RX.test(lastPara) &&
        (CONVERSATIONAL_OUTRO_RX.test(lastPara) ||
          ((afterSignOff || precededByDivider) && /\?\s*$/.test(lastPara)));
      if (looksLikeOutro) {
        docEnd = paraStart;
      }
    }
  }

  const introLines = trimEdgeDividers(lines.slice(0, docStart));
  const docLines = trimEdgeDividers(lines.slice(docStart, docEnd));
  const outroLines = trimEdgeDividers(lines.slice(docEnd));

  if (docLines.join('\n').trim().split(/\s+/).length < 25) {
    return null;
  }

  const segments: MessageSegment[] = [];
  if (introLines.length > 0) {
    segments.push({ kind: 'markdown', content: introLines.join('\n') });
  }
  segments.push({
    kind: 'document',
    docType: inferredType,
    content: formatDocumentCardContent(docLines.join('\n'), inferredType),
  });
  if (outroLines.length > 0) {
    segments.push({ kind: 'markdown', content: outroLines.join('\n') });
  }
  return segments;
}

/**
 * Parses an assistant reply into plain conversational markdown segments and
 * dedicated Document Card segments.
 */
export function splitMessageIntoDocumentSegments(
  rawText: string,
  previousUserText = ''
): MessageSegment[] {
  if (!rawText) return [];

  if (/\[\[ONENU_DOC:/i.test(rawText)) {
    const segments: MessageSegment[] = [];
    let lastIndex = 0;
    const rx = new RegExp(COMPLETE_DOC_BLOCK_RX.source, 'gi');
    let match: RegExpExecArray | null;

    while ((match = rx.exec(rawText)) !== null) {
      const before = rawText.slice(lastIndex, match.index).trim();
      if (before) {
        segments.push({ kind: 'markdown', content: before });
      }
      const docTypeLabel = normalizeDocumentLabel(match[1]);
      const docContent = formatDocumentCardContent(match[2], docTypeLabel);
      if (docContent) {
        segments.push({
          kind: 'document',
          docType: docTypeLabel,
          content: docContent,
        });
      }
      lastIndex = rx.lastIndex;
    }

    const remainder = rawText.slice(lastIndex);
    const openMatch = remainder.match(OPEN_DOC_TAG_RX);
    if (openMatch && openMatch.index !== undefined) {
      const beforeOpen = remainder.slice(0, openMatch.index).trim();
      if (beforeOpen) {
        segments.push({ kind: 'markdown', content: beforeOpen });
      }
      const openDocType = normalizeDocumentLabel(openMatch[1]);
      const streamingBody = formatDocumentCardContent(
        openMatch[2].replace(/\r\n/g, '\n').replace(TRAILING_PARTIAL_CLOSE_TAG_RX, ''),
        openDocType
      );
      segments.push({
        kind: 'document',
        docType: openDocType,
        content: streamingBody,
        isStreamingOpen: true,
      });
    } else {
      const cleanTail = remainder
        .replace(TRAILING_PARTIAL_OPEN_TAG_RX, '')
        .trim();
      if (cleanTail) {
        segments.push({ kind: 'markdown', content: cleanTail });
      }
    }

    if (segments.length > 0) {
      return segments;
    }
  }

  // Fallback for models or turns without explicit [[ONENU_DOC:...]] markers
  const heuristic = heuristicSplitDocument(rawText, previousUserText);
  if (heuristic) return heuristic;

  const cleaned = rawText.replace(TRAILING_PARTIAL_OPEN_TAG_RX, '');
  return cleaned ? [{ kind: 'markdown', content: cleaned }] : [];
}
