import React, { useMemo, useState } from 'react';
import katex from 'katex';
import { Check, Copy, FileText } from 'lucide-react';
import type { VisualBlockData } from '../types/chat';
import { splitMessageIntoDocumentSegments } from '../utils/documentCards';
import { copyTextToClipboard } from '../utils/media';
import { VisualBlockRenderer } from './VisualBlockRenderer';

interface MarkdownContentProps {
  content: string;
  checkedSteps?: Record<string, boolean>;
  onToggleStep?: (stepKey: string, defaultChecked: boolean) => void;
  enableDocumentCards?: boolean;
  previousUserText?: string;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-300/90 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F141B]">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-[#EEF2F7] dark:bg-slate-900/60">
        <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] dark:focus-visible:ring-[#60A5FA] rounded px-1.5 py-0.5"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-900 dark:text-slate-200 scroll-thin">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function KatexMath({ expr, displayMode = false }: { expr: string; displayMode?: boolean }) {
  const html = useMemo(() => {
    const raw = expr.trim().replace(/\\degree\b/g, '^\\circ');
    const cleaned =
      !displayMode && !/&|\\text\{/.test(raw)
        ? raw.replace(/(\d)\s+(?=\d)/g, '$1')
        : raw;
    if (!cleaned) return '';
    try {
      return katex.renderToString(cleaned, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
      });
    } catch {
      return '';
    }
  }, [expr, displayMode]);

  if (!html) {
    return (
      <span className={displayMode ? 'block font-mono text-sm' : 'font-mono text-[0.95em]'}>
        {expr}
      </span>
    );
  }

  return (
    <span
      className={
        displayMode
          ? 'block text-center text-slate-950 dark:text-slate-200'
          : 'inline-block align-baseline whitespace-nowrap text-slate-950 dark:text-slate-200 [&_.katex]:whitespace-nowrap'
      }
      // KaTeX output with trust:false is safe mathematical HTML markup
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function MathBlock({ expr }: { expr: string }) {
  return (
    <div className="my-4 max-w-full overflow-x-auto no-scrollbar py-0.5 text-center text-[15px] leading-[1.72] text-slate-950 dark:text-slate-200">
      <KatexMath expr={expr} displayMode />
    </div>
  );
}

function looksLikeInlineMath(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  // Pure prose currency span like "50 and" or "1,200 per month" must stay literal text
  if (/^\d[\d.,]*\s+[a-zA-Z]{2,}/.test(trimmed) && !/[\\^_=+*/{}°<>≤≥≠≈×÷±]/.test(trimmed)) {
    return false;
  }
  return true;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches: [label](url), **bold**, `code`, ~~strike~~, *italic*, \(inline math\), $inline math$, bare https:// URL
  const pattern =
    /(\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|~~([^~]+)~~|\*([^*]+)\*|\\\((.+?)\\\)|\$(?!\s)((?:\\.|[^$\\])+?)(?<!\s)\$|(https?:\/\/[^\s)<>]+))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const key = `${keyPrefix}-${idx++}`;
    if (match[2] && match[3]) {
      const url = match[3];
      if (isSafeUrl(url)) {
        nodes.push(
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0B47A9] dark:text-[#60A5FA] font-medium underline decoration-[#0B47A9]/40 dark:decoration-[#60A5FA]/40 underline-offset-2 hover:decoration-current transition-colors"
          >
            {match[2]}
          </a>
        );
      } else {
        nodes.push(match[2]);
      }
    } else if (match[4]) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-950 dark:text-slate-50">
          {renderInline(match[4], key)}
        </strong>
      );
    } else if (match[5]) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-[#EEF2F7] dark:bg-slate-800/90 text-[0.875em] font-mono text-slate-900 dark:text-slate-200"
        >
          {match[5]}
        </code>
      );
    } else if (match[6]) {
      nodes.push(
        <del key={key} className="opacity-70">
          {match[6]}
        </del>
      );
    } else if (match[7]) {
      nodes.push(
        <em key={key} className="italic">
          {match[7]}
        </em>
      );
    } else if (match[8]) {
      nodes.push(<KatexMath key={key} expr={match[8]} />);
    } else if (match[9]) {
      const candidate = match[9];
      if (!looksLikeInlineMath(candidate)) {
        // Re-emit literal opening dollar and continue scanning from right after '$'
        nodes.push('$');
        pattern.lastIndex = match.index + 1;
        lastIndex = match.index + 1;
        continue;
      }
      if (/^\d+(?:[.,]\d+)?(?:\s|$)/.test(candidate) && !/[\\^_=+\-*/a-zA-Z°%]/.test(candidate)) {
        // Single plain number like $72$ or $288$ stays crisp without splitting digits
        nodes.push(
          <span key={key} className="whitespace-nowrap tabular-nums">
            {candidate}
          </span>
        );
      } else {
        nodes.push(<KatexMath key={key} expr={candidate} />);
      }
    } else if (match[10]) {
      const cleanUrl = match[10].replace(/[.,;:!?]+$/, '');
      const trailing = match[10].slice(cleanUrl.length);
      if (isSafeUrl(cleanUrl)) {
        nodes.push(
          <React.Fragment key={key}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0B47A9] dark:text-[#60A5FA] font-medium underline decoration-[#0B47A9]/40 dark:decoration-[#60A5FA]/40 underline-offset-2 hover:decoration-current break-all"
            >
              {cleanUrl}
            </a>
            {trailing}
          </React.Fragment>
        );
      } else {
        nodes.push(match[10]);
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * Lightly normalizes raw markdown so headings, lists, blockquotes, and display math
 * always receive clean Gemini-style blank-line separation—even if a BYOK model emits
 * slightly cramped output. Fenced code blocks and `onenu-visual` JSON stay untouched.
 */
function normalizeGeminiMarkdown(raw: string, skipTrailingQuestionSplit = false): string[] {
  const inputLines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inFence = false;
  let displayMathClosing: string | null = null;

  const isHeading = (l: string) => /^(#{1,4})\s+/.test(l);
  const isQuote = (l: string) => /^\s*>/.test(l);
  const isListItem = (l: string) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l);
  const isRule = (l: string) => /^(-{3,}|\*{3,}|_{3,})\s*$/.test(l.trim());
  const isBlank = (l: string) => l.trim() === '';
  const pushBlankIfNeeded = () => {
    if (out.length > 0 && !isBlank(out[out.length - 1])) {
      out.push('');
    }
  };

  for (let i = 0; i < inputLines.length; i++) {
    const line = inputLines[i];
    const trimmed = line.trim();

    if (/^```/.test(line)) {
      if (!inFence) pushBlankIfNeeded();
      inFence = !inFence;
      out.push(line);
      if (!inFence && i + 1 < inputLines.length && !isBlank(inputLines[i + 1])) {
        out.push('');
      }
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    if (displayMathClosing) {
      out.push(line);
      const closed =
        displayMathClosing === '$$' || displayMathClosing === '\\]'
          ? trimmed === displayMathClosing || trimmed.endsWith(displayMathClosing)
          : trimmed === displayMathClosing || trimmed.includes(displayMathClosing);
      if (closed) {
        displayMathClosing = null;
        if (i + 1 < inputLines.length && !isBlank(inputLines[i + 1])) {
          out.push('');
        }
      }
      continue;
    }

    if (/^\$\$.+?\$\$$/.test(trimmed) || /^\\\[.+?\\\]$/.test(trimmed)) {
      pushBlankIfNeeded();
      out.push(line);
      if (i + 1 < inputLines.length && !isBlank(inputLines[i + 1])) {
        out.push('');
      }
      continue;
    }

    const envBeginMatch = trimmed.match(/^\\begin\{(aligned|align\*?|equation\*?|gather\*?|cases)\}/);
    if (
      trimmed === '$$' ||
      trimmed === '\\[' ||
      trimmed.startsWith('$$') ||
      trimmed.startsWith('\\[') ||
      envBeginMatch
    ) {
      pushBlankIfNeeded();
      out.push(line);
      const expectedClose = trimmed.startsWith('$$')
        ? '$$'
        : trimmed.startsWith('\\[')
          ? '\\]'
          : `\\end{${envBeginMatch![1]}}`;
      const closesSameLine =
        expectedClose === '$$' || expectedClose === '\\]'
          ? trimmed.length > 2 && trimmed.endsWith(expectedClose)
          : trimmed.includes(expectedClose);
      if (closesSameLine) {
        if (i + 1 < inputLines.length && !isBlank(inputLines[i + 1])) {
          out.push('');
        }
      } else {
        displayMathClosing = expectedClose;
      }
      continue;
    }

    // Collapse excessive runs of 3+ blank lines down to a single clean blank line
    if (isBlank(line)) {
      if (out.length > 0 && !isBlank(out[out.length - 1])) {
        out.push('');
      }
      continue;
    }

    const prev = out.length > 0 ? out[out.length - 1] : '';

    if (isHeading(line) || isRule(line)) {
      pushBlankIfNeeded();
      out.push(line);
      if (i + 1 < inputLines.length && !isBlank(inputLines[i + 1])) {
        out.push('');
      }
      continue;
    }

    if (isQuote(line) && !isBlank(prev) && !isQuote(prev)) {
      pushBlankIfNeeded();
    } else if (!isQuote(line) && !isBlank(prev) && isQuote(prev)) {
      pushBlankIfNeeded();
    } else if (isListItem(line) && !isBlank(prev) && !isListItem(prev) && !/^\s{2,}\S/.test(line)) {
      pushBlankIfNeeded();
    } else if (!isListItem(line) && !isBlank(prev) && isListItem(prev) && !/^\s{2,}\S/.test(line)) {
      pushBlankIfNeeded();
    } else if (
      !isBlank(prev) &&
      !isQuote(prev) &&
      !isListItem(prev) &&
      !isHeading(prev) &&
      !isRule(prev) &&
      !/^\s*\|/.test(prev) &&
      !/^\s*\$\$/.test(prev) &&
      !/^```/.test(prev) &&
      !isQuote(line) &&
      !isListItem(line) &&
      !/^\s*\|/.test(line) &&
      prev.trim().length >= 75 &&
      /[.!?]["”’']?\s*$/.test(prev.trim()) &&
      trimmed.length >= 30 &&
      /^[A-Z0-9"“‘'[*_]/.test(trimmed)
    ) {
      pushBlankIfNeeded();
    }

    out.push(line);
  }

  // Ensure any trailing follow-up question tacked onto the end of the final
  // prose paragraph sits cleanly on its own separate paragraph (skipped inside Document Cards).
  if (!skipTrailingQuestionSplit) {
    let lastIdx = out.length - 1;
    while (lastIdx >= 0 && isBlank(out[lastIdx])) lastIdx--;
    if (lastIdx >= 0) {
      const lastLine = out[lastIdx];
      const isPlainProse =
        !isHeading(lastLine) &&
        !isQuote(lastLine) &&
        !isListItem(lastLine) &&
        !isRule(lastLine) &&
        !/^```/.test(lastLine) &&
        !/^\s*\|/.test(lastLine) &&
        !/^\s*\$\$/.test(lastLine) &&
        lastLine.length >= 60 &&
        /\?\s*["”’']?\s*$/.test(lastLine);

      if (isPlainProse) {
        const followUpRx =
          /^(.*?(?<!\be\.g)(?<!\bi\.e)(?<!\bMr)(?<!\bMrs)(?<!\bMs)(?<!\bDr)(?<!\bProf)(?<!\bvs)(?<!\betc)[.!])\s+((?:Would you|Do you|Should I|Shall I|Want me|Care to|Could I|Could you|Can I|Can we|Would it|Does that|Does this|Did you|Have you|Are you|Is there|Is that|What(?:'s| is| are| kind| type| part| do| would)|Which|How(?:'s| do| does| would| about)|Where|When|Why|If you'd like|Ready to)\b[^.!?]*\?\s*["”’']?)$/i;
        const m = lastLine.match(followUpRx);
        if (m && m[1].trim().length >= 35 && m[2].trim().length >= 10) {
          out.splice(lastIdx, 1, m[1].trim(), '', m[2].trim());
        }
      }
    }
  }

  return out;
}

interface OrderedListEntry {
  text: string;
  subBullets: string[];
}

function MarkdownBody({
  content,
  checkedSteps,
  onToggleStep,
  inDocumentCard = false,
}: {
  content: string;
  checkedSteps?: Record<string, boolean>;
  onToggleStep?: (stepKey: string, defaultChecked: boolean) => void;
  inDocumentCard?: boolean;
}) {
  const lines = useMemo(
    () => normalizeGeminiMarkdown(content, inDocumentCard),
    [content, inDocumentCard]
  );
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = line.match(/^```([\w.+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].match(/^```\s*$/)) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing fence
      const rawCode = codeLines.join('\n');
      if (lang === 'onenu-visual') {
        let parsedVisual: VisualBlockData | null = null;
        try {
          const candidate = JSON.parse(rawCode) as VisualBlockData;
          if (candidate && typeof candidate.kind === 'string' && typeof candidate.title === 'string') {
            parsedVisual = candidate;
          }
        } catch {
          parsedVisual = null;
        }
        if (parsedVisual) {
          blocks.push(
            <VisualBlockRenderer key={`vis-${blocks.length}`} visual={parsedVisual} />
          );
        } else {
          blocks.push(
            <div
              key={`vis-pending-${blocks.length}`}
              className="my-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] px-4 py-3 text-xs text-slate-500 dark:text-slate-400"
            >
              Rendering diagram…
            </div>
          );
        }
      } else {
        blocks.push(<CodeBlock key={`code-${blocks.length}`} language={lang} code={rawCode} />);
      }
      continue;
    }

    // Block display math: $$ ... $$, \[ ... \], or standalone \begin{aligned|align|equation|gather}
    const trimmedLine = line.trim();
    const singleDollarBlock = trimmedLine.match(/^\$\$(.+?)\$\$$/);
    if (singleDollarBlock) {
      blocks.push(<MathBlock key={`math-${blocks.length}`} expr={singleDollarBlock[1]} />);
      i++;
      continue;
    }
    const singleBracketBlock = trimmedLine.match(/^\\\[(.+?)\\\]$/);
    if (singleBracketBlock) {
      blocks.push(<MathBlock key={`math-${blocks.length}`} expr={singleBracketBlock[1]} />);
      i++;
      continue;
    }
    if (
      trimmedLine === '$$' ||
      trimmedLine === '\\[' ||
      trimmedLine.startsWith('$$') ||
      trimmedLine.startsWith('\\[')
    ) {
      const closing = trimmedLine.startsWith('$$') ? '$$' : '\\]';
      const exprLines: string[] = [];
      const firstBody = trimmedLine.slice(2).trim();
      if (firstBody) exprLines.push(firstBody);
      i++;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur === closing) {
          i++;
          break;
        }
        if (cur.endsWith(closing) && cur.length > closing.length) {
          const tail = cur.slice(0, -closing.length).trim();
          if (tail) exprLines.push(tail);
          i++;
          break;
        }
        exprLines.push(lines[i]);
        i++;
      }
      if (exprLines.length > 0) {
        blocks.push(<MathBlock key={`math-${blocks.length}`} expr={exprLines.join('\n')} />);
      }
      continue;
    }
    const standaloneEnvMatch = trimmedLine.match(
      /^\\begin\{(aligned|align\*?|equation\*?|gather\*?|cases)\}/
    );
    if (standaloneEnvMatch) {
      const envName = standaloneEnvMatch[1];
      const endMarker = `\\end{${envName}}`;
      const exprLines: string[] = [trimmedLine];
      i++;
      if (!trimmedLine.includes(endMarker)) {
        while (i < lines.length) {
          exprLines.push(lines[i]);
          if (lines[i].includes(endMarker)) {
            i++;
            break;
          }
          i++;
        }
      }
      blocks.push(<MathBlock key={`math-${blocks.length}`} expr={exprLines.join('\n')} />);
      continue;
    }

    // Blank line
    if (!trimmedLine) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(trimmedLine)) {
      blocks.push(
        <hr key={`hr-${blocks.length}`} className="my-6 border-slate-200 dark:border-slate-800" />
      );
      i++;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClass =
        level === 1
          ? 'text-xl font-display font-semibold tracking-tight text-slate-950 dark:text-slate-50 mt-6 mb-2.5'
          : level === 2
            ? 'text-lg font-display font-semibold tracking-tight text-slate-950 dark:text-slate-50 mt-5 mb-2'
            : 'text-[15.5px] font-display font-semibold text-slate-950 dark:text-slate-100 mt-4 mb-2';
      blocks.push(
        <div key={`h-${blocks.length}`} className={headingClass}>
          {renderInline(text, `h-${blocks.length}`)}
        </div>
      );
      i++;
      continue;
    }

    // Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const headerCells = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      const key = `table-${blocks.length}`;
      blocks.push(
        <div key={key} className="my-5 overflow-x-auto rounded-xl border border-slate-300/90 dark:border-slate-800 scroll-thin">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-[#EEF2F7] dark:bg-slate-900/70">
              <tr>
                {headerCells.map((cell, ci) => (
                  <th
                    key={`${key}-th-${ci}`}
                    className="px-3.5 py-2.5 font-semibold text-slate-950 dark:text-slate-200 border-b border-slate-300/80 dark:border-slate-800 whitespace-nowrap"
                  >
                    {renderInline(cell, `${key}-th-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {rows.map((row, ri) => (
                <tr key={`${key}-r-${ri}`}>
                  {headerCells.map((_, ci) => (
                    <td
                      key={`${key}-c-${ri}-${ci}`}
                      className="px-3.5 py-2.5 text-slate-900 dark:text-slate-300 tabular-nums align-top"
                    >
                      {renderInline(row[ci] ?? '', `${key}-c-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const key = `q-${blocks.length}`;
      blocks.push(
        <blockquote
          key={key}
          className="my-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-900/70 border border-slate-300/85 dark:border-slate-800 px-4 py-3.5 text-[15px] leading-[1.7] text-slate-900 dark:text-slate-300"
        >
          {quoteLines.map((ql, qi) => (
            <p key={`${key}-${qi}`} className="mb-3 last:mb-0 whitespace-pre-wrap">
              {renderInline(ql, `${key}-${qi}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list (supports interactive GFM task checkboxes - [ ] / - [x])
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        if (/^\s*[-*•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
          i++;
          while (
            i < lines.length &&
            /^\s{2,}\S/.test(lines[i]) &&
            !/^\s*[-*•]\s+/.test(lines[i]) &&
            !/^\s*\d+[.)]\s+/.test(lines[i])
          ) {
            items[items.length - 1] += ` ${lines[i].trim()}`;
            i++;
          }
          continue;
        }
        if (
          lines[i].trim() === '' &&
          i + 1 < lines.length &&
          /^\s*[-*•]\s+/.test(lines[i + 1])
        ) {
          i++;
          continue;
        }
        break;
      }
      const key = `ul-${blocks.length}`;
      const hasAnyTask = items.some((it) => /^\[[ xX]\]\s+/.test(it));
      blocks.push(
        <ul
          key={key}
          className={`my-4 space-y-2.5 ${
            hasAnyTask
              ? 'pl-0 list-none'
              : 'pl-5 list-disc marker:text-slate-600 dark:marker:text-slate-500'
          }`}
        >
          {items.map((item, idx) => {
            const taskMatch = item.match(/^\[([ xX])\]\s+(.+)$/);
            if (taskMatch) {
              const defaultChecked = taskMatch[1].toLowerCase() === 'x';
              const stepKey = `${key}-task-${idx}`;
              const isChecked =
                checkedSteps && stepKey in checkedSteps
                  ? Boolean(checkedSteps[stepKey])
                  : defaultChecked;
              return (
                <li
                  key={stepKey}
                  className="text-[15px] leading-[1.7] text-slate-950 dark:text-slate-200"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    onClick={() => onToggleStep?.(stepKey, defaultChecked)}
                    className={`w-full flex items-start gap-2.5 text-left rounded-xl border px-3 py-2 transition-colors ${
                      isChecked
                        ? 'border-emerald-300 dark:border-emerald-900/50 bg-emerald-50/80 dark:bg-emerald-950/20 text-slate-600 dark:text-slate-400'
                        : 'border-slate-300/90 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#131922] hover:border-[#0F52BA]/50 dark:hover:border-[#60A5FA]/40'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-[#0F52BA] border-[#0F52BA] dark:bg-[#2563EB] dark:border-[#2563EB] text-white'
                          : 'border-slate-400 dark:border-slate-600 bg-white dark:bg-[#0F141B]'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className={isChecked ? 'line-through decoration-slate-500/70' : ''}>
                      {renderInline(taskMatch[2], stepKey)}
                    </span>
                  </button>
                </li>
              );
            }
            return (
              <li
                key={`${key}-${idx}`}
                className="pl-1 text-[15px] leading-[1.72] text-slate-950 dark:text-slate-200"
              >
                {renderInline(item, `${key}-${idx}`)}
              </li>
            );
          })}
        </ul>
      );
      continue;
    }

    // Ordered list (always counts sequentially 1., 2., 3. and preserves indented sub-bullets)
    const firstOrdMatch = line.match(/^\s*(\d+)[.)]\s+/);
    if (firstOrdMatch) {
      const startNum = Math.max(1, parseInt(firstOrdMatch[1], 10) || 1);
      const entries: OrderedListEntry[] = [];
      while (i < lines.length) {
        if (/^\s*\d+[.)]\s+/.test(lines[i])) {
          const entry: OrderedListEntry = {
            text: lines[i].replace(/^\s*\d+[.)]\s+/, ''),
            subBullets: [],
          };
          entries.push(entry);
          i++;
          // Attach indented sub-bullets and continuation lines to this numbered item
          while (i < lines.length) {
            const subBulletMatch = lines[i].match(/^\s{2,}[-*•]\s+(.+)$/);
            if (subBulletMatch) {
              entry.subBullets.push(subBulletMatch[1]);
              i++;
              continue;
            }
            if (
              /^\s{2,}\S/.test(lines[i]) &&
              !/^\s*\d+[.)]\s+/.test(lines[i]) &&
              !/^\s*[-*•]\s+/.test(lines[i])
            ) {
              if (entry.subBullets.length > 0) {
                entry.subBullets[entry.subBullets.length - 1] += ` ${lines[i].trim()}`;
              } else {
                entry.text += ` ${lines[i].trim()}`;
              }
              i++;
              continue;
            }
            if (
              lines[i].trim() === '' &&
              i + 1 < lines.length &&
              /^\s{2,}[-*•]\s+/.test(lines[i + 1])
            ) {
              i++;
              continue;
            }
            break;
          }
          continue;
        }
        // Peek past a single blank line if the next non-blank line continues the numbered list
        if (
          lines[i].trim() === '' &&
          i + 1 < lines.length &&
          /^\s*\d+[.)]\s+/.test(lines[i + 1])
        ) {
          i++;
          continue;
        }
        break;
      }
      const key = `ol-${blocks.length}`;
      blocks.push(
        <ol
          key={key}
          start={startNum}
          className="my-4 space-y-3 pl-6 list-decimal marker:text-slate-700 dark:marker:text-slate-400 marker:font-semibold marker:tabular-nums"
        >
          {entries.map((entry, idx) => (
            <li
              key={`${key}-${idx}`}
              className="pl-1 text-[15px] leading-[1.72] text-slate-950 dark:text-slate-200"
            >
              <div>{renderInline(entry.text, `${key}-${idx}`)}</div>
              {entry.subBullets.length > 0 && (
                <ul className="mt-2 space-y-1.5 pl-5 list-disc marker:text-slate-500 dark:marker:text-slate-500">
                  {entry.subBullets.map((sub, si) => (
                    <li
                      key={`${key}-${idx}-sub-${si}`}
                      className="pl-1 text-[14.5px] leading-[1.68] text-slate-900 dark:text-slate-300"
                    >
                      {renderInline(sub, `${key}-${idx}-sub-${si}`)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Standard paragraph (preserves clean single line breaks inside letter/memo header blocks)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].match(/^```/) &&
      !lines[i].match(/^(#{1,4})\s+/) &&
      !lines[i].trimStart().startsWith('>') &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('$$') &&
      !lines[i].trim().startsWith('\\[') &&
      !/^\\begin\{(?:aligned|align\*?|equation\*?|gather\*?|cases)\}/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    const key = `p-${blocks.length}`;
    blocks.push(
      <p
        key={key}
        className={`mt-0 mb-4 last:mb-0 whitespace-pre-wrap text-[15px] ${
          inDocumentCard ? 'leading-[1.65]' : 'leading-[1.72]'
        } text-slate-950 dark:text-slate-200`}
      >
        {paraLines.map((pl, pi) => (
          <React.Fragment key={`${key}-${pi}`}>
            {pi > 0 && <br />}
            {renderInline(pl, `${key}-${pi}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return (
    <div
      className={`${
        inDocumentCard ? 'onenu-doc-body leading-[1.65]' : 'onenu-prose leading-[1.72]'
      } space-y-4 whitespace-pre-wrap break-words`}
    >
      {blocks}
    </div>
  );
}

function DocumentCard({
  docType,
  content,
}: {
  docType: string;
  content: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(content.trim());
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="my-5 overflow-hidden rounded-2xl border border-slate-300/85 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#111722] shadow-[0_2px_12px_rgba(15,23,42,0.04)] dark:shadow-none">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-slate-200/90 dark:border-slate-800 bg-[#EEF2F7]/85 dark:bg-slate-900/75">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-3.5 h-3.5 text-[#0B47A9] dark:text-[#60A5FA] shrink-0" />
          <span className="text-[12px] font-semibold tracking-wide text-slate-700 dark:text-slate-300 truncate">
            {docType}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${docType}`}
          className="inline-flex items-center gap-1.5 min-h-[28px] px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:text-slate-950 hover:bg-white/90 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F52BA] dark:focus-visible:ring-[#60A5FA]"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="px-5 py-6 sm:px-8 sm:py-7 text-slate-950 dark:text-slate-100 leading-[1.65]">
        <MarkdownBody content={content} inDocumentCard />
      </div>
    </div>
  );
}

export function MarkdownContent({
  content,
  checkedSteps,
  onToggleStep,
  enableDocumentCards = false,
  previousUserText = '',
}: MarkdownContentProps) {
  const segments = useMemo(
    () =>
      enableDocumentCards
        ? splitMessageIntoDocumentSegments(content, previousUserText)
        : [{ kind: 'markdown' as const, content }],
    [content, enableDocumentCards, previousUserText]
  );

  if (!enableDocumentCards || (segments.length === 1 && segments[0].kind === 'markdown')) {
    return (
      <MarkdownBody
        content={segments[0]?.kind === 'markdown' ? segments[0].content : content}
        checkedSteps={checkedSteps}
        onToggleStep={onToggleStep}
      />
    );
  }

  return (
    <div className="space-y-4 first:*:mt-0 last:*:mb-0">
      {segments.map((seg, idx) =>
        seg.kind === 'document' ? (
          <DocumentCard key={`doc-${idx}`} docType={seg.docType} content={seg.content} />
        ) : (
          <MarkdownBody
            key={`md-${idx}`}
            content={seg.content}
            checkedSteps={checkedSteps}
            onToggleStep={onToggleStep}
          />
        )
      )}
    </div>
  );
}
