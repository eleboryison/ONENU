import PptxGenJS from 'pptxgenjs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  DocumentExportFormat,
  GroundingSource,
  PreziDeck,
  StructuredDocData,
  StructuredDocSection,
  WorkspaceBrandKit,
} from '../types/chat';

function slugifyFilename(raw: string, fallback = 'onenu-export'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return (cleaned || fallback).slice(0, 64);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function stripHexHash(hex: string, fallback = '0F52BA'): string {
  const clean = hex.replace('#', '').trim();
  return /^[0-9A-Fa-f]{6}$/.test(clean) ? clean.toUpperCase() : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = stripHexHash(hex);
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripMarkdownSymbols(text: string): string {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_#`~]/g, '')
    .trim();
}

/* ---------- Deterministic Markdown -> StructuredDocData Converter ---------- */

export function markdownToStructuredDoc(
  title: string,
  markdown: string,
  brand: WorkspaceBrandKit,
  workspaceName?: string,
  sources?: GroundingSource[]
): StructuredDocData {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections: StructuredDocSection[] = [];
  let current: StructuredDocSection = {
    heading: 'Overview',
    paragraphs: [],
    bullets: [],
    checklist: [],
  };

  const pushCurrentIfNotEmpty = () => {
    if (
      current.paragraphs.length > 0 ||
      (current.bullets && current.bullets.length > 0) ||
      (current.checklist && current.checklist.length > 0) ||
      current.table ||
      current.visual
    ) {
      sections.push({
        heading: stripMarkdownSymbols(current.heading),
        paragraphs: current.paragraphs.map(stripMarkdownSymbols).filter(Boolean),
        bullets: current.bullets?.length ? current.bullets.map(stripMarkdownSymbols).filter(Boolean) : undefined,
        checklist: current.checklist?.length ? current.checklist.map(stripMarkdownSymbols).filter(Boolean) : undefined,
        table: current.table
          ? {
              headers: current.table.headers.map(stripMarkdownSymbols),
              rows: current.table.rows.map((row) => row.map(stripMarkdownSymbols)),
            }
          : undefined,
        visual: current.visual,
      });
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Skip fenced code / visual blocks cleanly
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      if (lang === 'onenu-visual') {
        try {
          const parsed = JSON.parse(buf.join('\n'));
          if (parsed && typeof parsed.kind === 'string' && typeof parsed.title === 'string') {
            current.visual = parsed;
          }
        } catch {
          // ignore malformed visual block
        }
      } else if (buf.length > 0) {
        current.paragraphs.push(buf.join('\n'));
      }
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      pushCurrentIfNotEmpty();
      current = {
        heading: stripMarkdownSymbols(headingMatch[1]),
        paragraphs: [],
        bullets: [],
        checklist: [],
      };
      i++;
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => stripMarkdownSymbols(c.trim()));
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }
      current.table = { headers, rows };
      continue;
    }

    const taskMatch = line.match(/^\s*[-*•]\s+\[([ xX])\]\s+(.+)$/);
    if (taskMatch) {
      current.checklist = current.checklist ?? [];
      current.checklist.push(
        `${taskMatch[1].toLowerCase() === 'x' ? '[Done] ' : ''}${stripMarkdownSymbols(taskMatch[2])}`
      );
      i++;
      continue;
    }

    const bulletMatch = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      current.bullets = current.bullets ?? [];
      current.bullets.push(stripMarkdownSymbols(bulletMatch[1]));
      i++;
      continue;
    }

    const trimmed = line.replace(/^>\s?/, '').trim();
    if (trimmed && !/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      current.paragraphs.push(stripMarkdownSymbols(trimmed));
    }
    i++;
  }

  pushCurrentIfNotEmpty();

  const summary =
    sections[0]?.paragraphs[0] ||
    sections[0]?.bullets?.[0] ||
    'Generated with ONENU Document Studio.';

  return {
    id: `doc_${Date.now()}`,
    title: title.trim() || 'ONENU Document',
    subtitle: brand.tagline || undefined,
    summary,
    workspaceName,
    brand,
    sections:
      sections.length > 0
        ? sections
        : [{ heading: 'Document', paragraphs: [markdown.trim() || 'No content.'] }],
    sources,
    createdAt: Date.now(),
  };
}

/* ---------- PowerPoint (.pptx) Exporter ---------- */

export async function exportPreziToPptx(deck: PreziDeck): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = deck.title;
  pptx.subject = deck.subtitle || 'Created in ONENU Slide Studio';

  const primary = stripHexHash(deck.brand.primaryColor, '0F52BA');
  const accent = stripHexHash(deck.brand.accentColor, '0D9488');
  const fontFace = deck.brand.fontPairing || 'Outfit';

  // 1. Cover / Overview Map Slide
  const cover = pptx.addSlide();
  cover.background = { color: '0F172A' };
  cover.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 10,
    h: 0.14,
    fill: { color: primary },
  });

  if (deck.brand.logoDataUrl) {
    cover.addImage({
      data: deck.brand.logoDataUrl,
      x: 0.65,
      y: 0.45,
      w: 0.6,
      h: 0.6,
    });
  }

  cover.addText(deck.title, {
    x: 0.65,
    y: 1.55,
    w: 8.7,
    h: 1.3,
    fontSize: 34,
    bold: true,
    color: 'FFFFFF',
    fontFace,
  });

  if (deck.subtitle) {
    cover.addText(deck.subtitle, {
      x: 0.65,
      y: 2.85,
      w: 8.5,
      h: 0.7,
      fontSize: 16,
      color: 'CBD5E1',
      fontFace: 'DM Sans',
    });
  }

  // Topic map preview chips on cover slide
  const mapPreviewItems = deck.frames.slice(0, 6);
  mapPreviewItems.forEach((frame, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 0.65 + col * 3.0;
    const y = 3.75 + row * 0.78;
    cover.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: 2.8,
      h: 0.62,
      fill: { color: '1E293B' },
      line: { color: idx % 2 === 0 ? primary : accent, width: 1.2 },
    });
    cover.addText(`${idx + 1}. ${frame.title.slice(0, 34)}`, {
      x: x + 0.14,
      y: y + 0.12,
      w: 2.52,
      h: 0.38,
      fontSize: 10.5,
      bold: true,
      color: 'F8FAFC',
      fontFace: 'DM Sans',
    });
  });

  if (deck.brand.tagline) {
    cover.addText(deck.brand.tagline, {
      x: 0.65,
      y: 5.2,
      w: 8.7,
      h: 0.3,
      fontSize: 10,
      color: '94A3B8',
    });
  }
  cover.addNotes(deck.overviewNote || deck.subtitle || deck.title);

  // 2. Topic Slides
  deck.frames.forEach((frame, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: 'F8FAFC' };

    const barColor = stripHexHash(frame.clusterColor || deck.brand.primaryColor, primary);

    // Top accent rule
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.1,
      fill: { color: barColor },
    });

    // Kicker + Frame index
    slide.addText(`${String(idx + 1).padStart(2, '0')}  ·  ${frame.kicker.toUpperCase()}`, {
      x: 0.65,
      y: 0.35,
      w: 7.5,
      h: 0.32,
      fontSize: 10.5,
      bold: true,
      color: barColor,
      fontFace: 'DM Sans',
    });

    // Title
    slide.addText(frame.title, {
      x: 0.65,
      y: 0.7,
      w: 8.7,
      h: 0.75,
      fontSize: 25,
      bold: true,
      color: '0F172A',
      fontFace,
    });

    const hasSidePanel = Boolean(frame.calloutMetric || frame.visual);
    const bulletWidth = hasSidePanel ? 5.3 : 8.7;

    if (frame.bullets.length > 0) {
      slide.addText(
        frame.bullets.map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true },
        })),
        {
          x: 0.65,
          y: 1.65,
          w: bulletWidth,
          h: 3.2,
          fontSize: 14.5,
          color: '334155',
          fontFace: 'DM Sans',
          paraSpaceAfter: 12,
          valign: 'top',
        }
      );
    }

    if (frame.calloutMetric) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 6.25,
        y: 1.65,
        w: 3.1,
        h: 1.45,
        fill: { color: 'FFFFFF' },
        line: { color: barColor, width: 1.5 },
      });
      slide.addText(frame.calloutMetric.value, {
        x: 6.45,
        y: 1.82,
        w: 2.7,
        h: 0.65,
        fontSize: 26,
        bold: true,
        color: barColor,
        fontFace,
      });
      slide.addText(frame.calloutMetric.label, {
        x: 6.45,
        y: 2.48,
        w: 2.7,
        h: 0.45,
        fontSize: 11,
        color: '475569',
        fontFace: 'DM Sans',
      });
    }

    if (frame.visual) {
      const topY = frame.calloutMetric ? 3.3 : 1.65;
      if (
        (frame.visual.kind === 'bar' || frame.visual.kind === 'line' || frame.visual.kind === 'pie') &&
        frame.visual.labels?.length &&
        frame.visual.series?.length
      ) {
        const chartType =
          frame.visual.kind === 'pie'
            ? pptx.ChartType.pie
            : frame.visual.kind === 'line'
              ? pptx.ChartType.line
              : pptx.ChartType.bar;
        const chartData = frame.visual.series.map((s) => ({
          name: s.name,
          labels: frame.visual!.labels!,
          values: frame.visual!.labels!.map((_, li) => s.values[li] ?? 0),
        }));
        slide.addChart(chartType, chartData, {
          x: 6.25,
          y: topY,
          w: 3.15,
          h: frame.calloutMetric ? 1.85 : 3.2,
          showTitle: true,
          title: frame.visual.title,
          titleFontSize: 10,
          chartColors: [primary, accent, 'D97706', '475569'],
          showLegend: frame.visual.kind === 'pie',
        });
      } else if (frame.visual.nodes?.length) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 6.25,
          y: topY,
          w: 3.1,
          h: frame.calloutMetric ? 1.8 : 3.1,
          fill: { color: 'FFFFFF' },
          line: { color: 'CBD5E1', width: 1 },
        });
        const nodeText = frame.visual.nodes
          .slice(0, 5)
          .map((n, ni) => `${ni + 1}. ${n.label}${n.detail ? ` — ${n.detail}` : ''}`)
          .join('\n');
        slide.addText(`${frame.visual.title}\n\n${nodeText}`, {
          x: 6.4,
          y: topY + 0.14,
          w: 2.8,
          h: frame.calloutMetric ? 1.55 : 2.8,
          fontSize: 10.5,
          color: '1E293B',
          valign: 'top',
        });
      }
    }

    // Footer bar
    slide.addText(
      `${deck.title}${deck.brand.tagline ? ` · ${deck.brand.tagline}` : ''}`,
      {
        x: 0.65,
        y: 5.2,
        w: 7.5,
        h: 0.25,
        fontSize: 9,
        color: '64748B',
      }
    );
    slide.addText(`${idx + 1} / ${deck.frames.length}`, {
      x: 8.4,
      y: 5.2,
      w: 0.95,
      h: 0.25,
      fontSize: 9,
      align: 'right',
      color: '64748B',
    });

    if (frame.speakerNotes) {
      slide.addNotes(frame.speakerNotes);
    }
  });

  const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
  triggerBlobDownload(blob, `${slugifyFilename(deck.title, 'live-canvas')}.pptx`);
}

/* ---------- Prezi-Style Interactive Offline HTML Presentation Exporter ---------- */

export function exportPreziToInteractiveHtml(deck: PreziDeck): void {
  const safeData = JSON.stringify(deck).replace(/</g, '\\u003c');
  const themeId = deck.theme || 'obsidian-cinema';
  const themeStyles: Record<
    string,
    {
      stageBg: string;
      headerBg: string;
      headerBorder: string;
      text: string;
      muted: string;
      cardBg: string;
      cardBorder: string;
      dotColor: string;
      orbA: string;
      orbB: string;
      pathInactive: string;
      pathActive: string;
      bulletText: string;
      isLight: boolean;
    }
  > = {
    'obsidian-cinema': {
      stageBg: 'radial-gradient(circle at 50% 42%, #17233C 0%, #070B14 78%)',
      headerBg: 'rgba(11, 17, 30, 0.9)',
      headerBorder: 'rgba(148, 163, 184, 0.18)',
      text: '#F8FAFC',
      muted: '#94A3B8',
      cardBg: 'rgba(13, 20, 36, 0.92)',
      cardBorder: 'rgba(148, 163, 184, 0.24)',
      dotColor: 'rgba(148, 163, 184, 0.34)',
      orbA: 'rgba(59, 130, 246, 0.38)',
      orbB: 'rgba(45, 212, 191, 0.3)',
      pathInactive: 'rgba(148, 163, 184, 0.28)',
      pathActive: '#60A5FA',
      bulletText: '#CBD5E1',
      isLight: false,
    },
    'editorial-light': {
      stageBg: 'radial-gradient(circle at 50% 40%, #FFFFFF 0%, #E8EEF5 82%)',
      headerBg: 'rgba(255, 255, 255, 0.9)',
      headerBorder: 'rgba(15, 23, 42, 0.12)',
      text: '#0F172A',
      muted: '#64748B',
      cardBg: 'rgba(255, 255, 255, 0.94)',
      cardBorder: 'rgba(15, 23, 42, 0.14)',
      dotColor: 'rgba(15, 23, 42, 0.2)',
      orbA: 'rgba(15, 82, 186, 0.22)',
      orbB: 'rgba(14, 165, 233, 0.2)',
      pathInactive: 'rgba(100, 116, 139, 0.26)',
      pathActive: '#0F52BA',
      bulletText: '#334155',
      isLight: true,
    },
    'warm-documentary': {
      stageBg: 'radial-gradient(circle at 50% 40%, #2C211B 0%, #130E0B 80%)',
      headerBg: 'rgba(23, 17, 14, 0.9)',
      headerBorder: 'rgba(251, 191, 36, 0.2)',
      text: '#FFFBEB',
      muted: 'rgba(253, 230, 138, 0.72)',
      cardBg: 'rgba(29, 22, 18, 0.92)',
      cardBorder: 'rgba(251, 191, 36, 0.24)',
      dotColor: 'rgba(251, 191, 36, 0.28)',
      orbA: 'rgba(217, 119, 6, 0.36)',
      orbB: 'rgba(244, 63, 94, 0.24)',
      pathInactive: 'rgba(251, 191, 36, 0.24)',
      pathActive: '#F59E0B',
      bulletText: '#FEF3C7',
      isLight: false,
    },
    'bold-keynote': {
      stageBg: 'radial-gradient(circle at 50% 42%, #241345 0%, #090413 80%)',
      headerBg: 'rgba(14, 7, 29, 0.9)',
      headerBorder: 'rgba(196, 181, 253, 0.2)',
      text: '#FFFFFF',
      muted: 'rgba(221, 214, 254, 0.72)',
      cardBg: 'rgba(22, 11, 44, 0.92)',
      cardBorder: 'rgba(196, 181, 253, 0.24)',
      dotColor: 'rgba(196, 181, 253, 0.32)',
      orbA: 'rgba(236, 72, 153, 0.36)',
      orbB: 'rgba(124, 58, 237, 0.38)',
      pathInactive: 'rgba(196, 181, 253, 0.24)',
      pathActive: '#F472B6',
      bulletText: '#EDE9FE',
      isLight: false,
    },
  };
  const t = themeStyles[themeId] || themeStyles['obsidian-cinema'];

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${escapeHtml(deck.title)} — Live Canvas</title>
<style>
  :root {
    --primary: ${deck.brand.primaryColor || t.pathActive};
    --accent: ${deck.brand.accentColor || t.pathActive};
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "${escapeHtml(deck.brand.fontPairing || 'Outfit')}", system-ui, -apple-system, sans-serif;
    background: ${t.isLight ? '#E8EEF5' : '#070B14'};
    color: ${t.text};
    height: 100vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  header {
    height: 54px;
    padding: 0 18px;
    border-bottom: 1px solid ${t.headerBorder};
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: ${t.headerBg};
    backdrop-filter: blur(12px);
    z-index: 20;
  }
  .btn {
    background: ${t.isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.08)'};
    color: ${t.text};
    border: 1px solid ${t.headerBorder};
    padding: 6px 12px;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background 180ms ease;
  }
  .btn:hover { background: ${t.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.16)'}; }
  .btn.primary { background: var(--primary); color: #FFFFFF; border-color: transparent; }
  .stage {
    position: relative;
    flex: 1;
    overflow: hidden;
    background: ${t.stageBg};
  }
  /* Live Cinematic Background Layers */
  .bg-parallax {
    position: absolute;
    inset: -32px;
    pointer-events: none;
    transition: transform 950ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform;
  }
  .orb-wrap-a {
    position: absolute;
    top: -120px;
    left: -100px;
    width: 760px;
    height: 760px;
    transition: transform 1000ms ease-out;
  }
  .orb-wrap-b {
    position: absolute;
    bottom: -140px;
    right: -100px;
    width: 780px;
    height: 780px;
    transition: transform 1000ms ease-out;
  }
  .orb-a {
    width: 100%;
    height: 100%;
    border-radius: 9999px;
    background: ${t.orbA};
    filter: blur(110px);
    animation: onenu-aurora-drift 18s ease-in-out infinite;
    will-change: transform;
  }
  .orb-b {
    width: 100%;
    height: 100%;
    border-radius: 9999px;
    background: ${t.orbB};
    filter: blur(120px);
    animation: onenu-aurora-drift-alt 22s ease-in-out infinite;
    will-change: transform;
  }
  .center-aura {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 620px;
    height: 620px;
    border-radius: 9999px;
    background: radial-gradient(circle, ${t.orbB}, ${t.orbA} 48%, transparent 72%);
    filter: blur(130px);
    opacity: ${t.isLight ? '0.45' : '0.42'};
    animation: onenu-aura-breathe 8s ease-in-out infinite;
    pointer-events: none;
  }
  .cinema-beam {
    position: absolute;
    left: -20%;
    right: -20%;
    top: -15%;
    height: 130%;
    background: linear-gradient(108deg, transparent 22%, ${t.isLight ? 'rgba(15,82,186,0.08)' : 'rgba(255,255,255,0.07)'} 42%, ${t.orbA} 50%, ${t.isLight ? 'rgba(14,165,233,0.06)' : 'rgba(255,255,255,0.03)'} 58%, transparent 76%);
    filter: blur(34px);
    animation: onenu-beam-sweep 16s ease-in-out infinite;
    pointer-events: none;
    will-change: transform, opacity;
  }
  .orbital-ring {
    position: absolute;
    left: 50%;
    top: 50%;
    border-radius: 9999px;
    pointer-events: none;
    will-change: transform;
  }
  .orbital-ring.inner {
    width: 680px;
    height: 680px;
    border: 1px dashed ${t.isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.11)'};
    animation: onenu-ring-spin 90s linear infinite;
  }
  .orbital-ring.outer {
    width: 1040px;
    height: 1040px;
    border: 1px solid ${t.isLight ? 'rgba(15,82,186,0.08)' : 'rgba(255,255,255,0.075)'};
    animation: onenu-ring-spin-rev 120s linear infinite;
  }
  .ring-dot {
    position: absolute;
    border-radius: 9999px;
    background: ${t.pathActive};
    box-shadow: 0 0 18px 3px ${t.pathActive};
  }
  .ring-dot.d1 { top: -6px; left: 50%; width: 12px; height: 12px; margin-left: -6px; opacity: ${t.isLight ? '0.55' : '0.88'}; }
  .ring-dot.d2 { bottom: 32px; left: 18%; width: 8px; height: 8px; opacity: ${t.isLight ? '0.45' : '0.72'}; }
  .dot-field {
    position: absolute;
    inset: -96px;
    opacity: 0.78;
    background-image: radial-gradient(${t.dotColor} 1.4px, transparent 1.4px);
    background-size: 40px 40px;
    transition: transform 900ms ease-out;
    pointer-events: none;
  }
  .stars {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .star {
    position: absolute;
    border-radius: 9999px;
    background: ${t.isLight ? t.pathActive : 'rgba(255,255,255,0.92)'};
    box-shadow: 0 0 12px 2px ${t.isLight ? t.orbA : t.pathActive};
    animation: onenu-star-twinkle 4.6s ease-in-out infinite;
    will-change: transform, opacity;
  }
  .vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: ${t.isLight
      ? 'radial-gradient(circle at 50% 48%, transparent 52%, rgba(15,23,42,0.08) 100%)'
      : 'radial-gradient(circle at 50% 48%, transparent 48%, rgba(2,6,15,0.56) 100%)'};
  }
  .flight-active {
    animation: onenu-flight-dash 1.2s linear infinite;
  }
  @keyframes onenu-aurora-drift {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
    33% { transform: translate3d(6%, -4%, 0) scale(1.1); }
    66% { transform: translate3d(-4%, 6%, 0) scale(0.95); }
  }
  @keyframes onenu-aurora-drift-alt {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1.04); }
    50% { transform: translate3d(-7%, -6%, 0) scale(0.92); }
  }
  @keyframes onenu-aura-breathe {
    0%, 100% { transform: translate3d(-50%, -50%, 0) scale(1); opacity: 0.35; }
    50% { transform: translate3d(-50%, -50%, 0) scale(1.12); opacity: 0.62; }
  }
  @keyframes onenu-ring-spin {
    from { transform: translate3d(-50%, -50%, 0) rotate(0deg); }
    to { transform: translate3d(-50%, -50%, 0) rotate(360deg); }
  }
  @keyframes onenu-ring-spin-rev {
    from { transform: translate3d(-50%, -50%, 0) rotate(360deg); }
    to { transform: translate3d(-50%, -50%, 0) rotate(0deg); }
  }
  @keyframes onenu-beam-sweep {
    0%, 100% { transform: translate3d(-18%, -12%, 0) rotate(-24deg); opacity: 0.35; }
    50% { transform: translate3d(18%, 8%, 0) rotate(-18deg); opacity: 0.72; }
  }
  @keyframes onenu-star-twinkle {
    0%, 100% { opacity: 0.25; transform: scale(0.85); }
    50% { opacity: 0.95; transform: scale(1.22); }
  }
  @keyframes onenu-flight-dash {
    0% { stroke-dashoffset: 36; }
    100% { stroke-dashoffset: 0; }
  }
  .world {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 0;
    height: 0;
    transform-origin: 0 0;
    transition: transform 820ms cubic-bezier(0.22, 1, 0.36, 1);
    z-index: 5;
  }
  .frame-card {
    position: absolute;
    width: 440px;
    margin-left: -220px;
    margin-top: -165px;
    background: ${t.cardBg};
    backdrop-filter: blur(14px);
    border: 1.5px solid ${t.cardBorder};
    border-radius: 20px;
    padding: 24px;
    cursor: pointer;
    box-shadow: 0 24px 60px rgba(0, 0, 0, ${t.isLight ? '0.14' : '0.48'});
    transition: border-color 250ms ease, box-shadow 250ms ease;
  }
  .frame-card.active {
    border-color: var(--primary);
    box-shadow: 0 28px 80px rgba(15, 82, 186, 0.35);
  }
  .kicker {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 700;
    color: var(--accent);
    margin-bottom: 6px;
  }
  .title { font-size: 21px; font-weight: 700; line-height: 1.25; margin-bottom: 12px; color: ${t.text}; }
  .bullets { padding-left: 18px; display: grid; gap: 7px; font-size: 14px; color: ${t.bulletText}; line-height: 1.45; }
  .metric {
    margin-top: 14px;
    padding: 10px 14px;
    border-radius: 12px;
    background: ${t.isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.05)'};
    border-left: 3px solid var(--primary);
  }
  .metric-val { font-size: 22px; font-weight: 700; color: ${t.text}; }
  .metric-lbl { font-size: 12px; color: ${t.muted}; }
  .notes {
    padding: 12px 18px;
    border-top: 1px solid ${t.headerBorder};
    background: ${t.headerBg};
    backdrop-filter: blur(12px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    font-size: 13px;
    color: ${t.bulletText};
    z-index: 20;
  }
  @media (prefers-reduced-motion: reduce) {
    .world, .bg-parallax, .orb-wrap-a, .orb-wrap-b, .dot-field { transition: none; }
    .orb-a, .orb-b, .center-aura, .cinema-beam, .orbital-ring, .star, .flight-active { animation: none; }
  }
</style>
</head>
<body>
  <header>
    <div>
      <strong style="font-size:15px;">${escapeHtml(deck.title)}</strong>
      <span id="counter" style="margin-left:10px;font-size:12px;color:${t.muted};">Overview</span>
    </div>
    <div style="display:flex;gap:8px;">
      <button class="btn" onclick="goOverview()">Overview</button>
      <button class="btn" onclick="prev()">Prev</button>
      <button class="btn primary" onclick="next()">Next</button>
    </div>
  </header>
  <main class="stage" id="stage">
    <div class="orb-wrap-a" id="orbA"><div class="orb-a"></div></div>
    <div class="orb-wrap-b" id="orbB"><div class="orb-b"></div></div>
    <div class="center-aura"></div>
    <div class="cinema-beam"></div>
    <div class="orbital-ring inner"><span class="ring-dot d1"></span></div>
    <div class="orbital-ring outer"><span class="ring-dot d2"></span></div>
    <div class="dot-field" id="dotField"></div>
    <div class="stars" id="starsLayer"></div>
    <div class="vignette"></div>
    <div id="world" class="world">
      <svg id="paths" width="3200" height="2200" viewBox="-1600 -1100 3200 2200" style="position:absolute;left:-1600px;top:-1100px;pointer-events:none;"></svg>
    </div>
  </main>
  <footer class="notes">
    <span id="notesText">${escapeHtml(deck.overviewNote || 'Click any topic cluster or press Right Arrow to navigate.')}</span>
    <span style="white-space:nowrap;color:${t.muted};">Arrows: Navigate · Esc: Overview</span>
  </footer>
<script>
  const DECK = ${safeData};
  let current = -1;
  let pointerX = 0, pointerY = 0;
  const world = document.getElementById('world');
  const paths = document.getElementById('paths');
  const counter = document.getElementById('counter');
  const notesText = document.getElementById('notesText');
  const orbA = document.getElementById('orbA');
  const orbB = document.getElementById('orbB');
  const dotField = document.getElementById('dotField');
  const starsLayer = document.getElementById('starsLayer');

  function esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  // Twinkling starfield depth particles
  const STARS = [
    ['6%','14%',2.5,'0s','4.2s'],['14%','62%',3.5,'1.1s','5.4s'],['21%','28%',2,'2.3s','3.9s'],
    ['28%','82%',3,'0.6s','4.8s'],['36%','11%',2,'1.8s','5.1s'],['42%','48%',2.5,'3.1s','4.6s'],
    ['49%','76%',2,'0.4s','5.6s'],['55%','19%',3.5,'2.7s','4.4s'],['63%','66%',2.5,'1.4s','5.2s'],
    ['70%','31%',2,'0.9s','4.1s'],['76%','84%',3,'2.1s','5.0s'],['83%','15%',2.5,'3.4s','4.5s'],
    ['89%','53%',3.5,'0.3s','5.8s'],['93%','74%',2,'1.9s','4.3s'],['11%','88%',2,'2.8s','4.9s'],
    ['33%','64%',1.5,'1.2s','3.8s'],['60%','8%',2,'0.7s','5.3s'],['79%','41%',1.5,'2.5s','4.7s']
  ];
  STARS.forEach(([l,tp,sz,d,dur]) => {
    const s = document.createElement('span');
    s.className = 'star';
    s.style.cssText = 'left:' + l + ';top:' + tp + ';width:' + sz + 'px;height:' + sz + 'px;animation-delay:' + d + ';animation-duration:' + dur + ';';
    starsLayer.appendChild(s);
  });

  // Render animated flight paths
  const pathEls = [];
  for (let i = 0; i < DECK.frames.length - 1; i++) {
    const a = DECK.frames[i], b = DECK.frames[i + 1];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - (i % 2 === 0 ? 120 : -120);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M ' + a.x + ' ' + a.y + ' Q ' + mx + ' ' + my + ' ' + b.x + ' ' + b.y);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', '${t.pathInactive}');
    p.setAttribute('stroke-width', '3.5');
    p.setAttribute('stroke-dasharray', '14 16');
    paths.appendChild(p);
    pathEls.push(p);
  }

  DECK.frames.forEach((f, idx) => {
    const el = document.createElement('div');
    el.className = 'frame-card';
    el.id = 'frame-' + idx;
    el.style.transform = 'translate(' + f.x + 'px, ' + f.y + 'px) rotate(' + (f.rotationDeg || 0) + 'deg)';
    el.onclick = () => focusFrame(idx);
    el.innerHTML =
      '<div class="kicker">' + (idx + 1) + ' · ' + esc(f.kicker) + '</div>' +
      '<div class="title">' + esc(f.title) + '</div>' +
      '<ul class="bullets">' + f.bullets.map((b) => '<li>' + esc(b) + '</li>').join('') + '</ul>' +
      (f.calloutMetric ? '<div class="metric"><div class="metric-val">' + esc(f.calloutMetric.value) + '</div><div class="metric-lbl">' + esc(f.calloutMetric.label) + '</div></div>' : '');
    world.appendChild(el);
  });

  function updateParallax() {
    const camX = current >= 0 ? -DECK.frames[current].x * 0.06 : 0;
    const camY = current >= 0 ? -DECK.frames[current].y * 0.06 : 0;
    const px = camX + pointerX * 26;
    const py = camY + pointerY * 22;
    orbA.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0)';
    orbB.style.transform = 'translate3d(' + (-px * 0.85) + 'px,' + (-py * 0.85) + 'px,0)';
    dotField.style.transform = 'translate3d(' + ((px * 1.4) % 80) + 'px,' + ((py * 1.4) % 80) + 'px,0)';
  }

  function updateCamera() {
    document.querySelectorAll('.frame-card').forEach((el, idx) => {
      el.classList.toggle('active', idx === current);
    });
    pathEls.forEach((p, idx) => {
      const active = current < 0 || current === idx || current === idx + 1;
      p.setAttribute('stroke', active ? '${t.pathActive}' : '${t.pathInactive}');
      p.setAttribute('stroke-width', active ? '5' : '3');
      p.classList.toggle('flight-active', active);
    });
    if (current < 0) {
      const vw = window.innerWidth, vh = window.innerHeight - 110;
      let maxR = 1200;
      DECK.frames.forEach((f) => { maxR = Math.max(maxR, Math.hypot(f.x || 0, f.y || 0) + 460); });
      const fitScale = Math.max(0.24, Math.min(0.68, Math.min(vw / (maxR * 1.9), vh / (maxR * 1.3))));
      world.style.transform = 'scale(' + fitScale + ') translate3d(0,0,0)';
      counter.textContent = 'Overview · ' + DECK.frames.length + ' topics';
      notesText.textContent = DECK.overviewNote || DECK.subtitle || 'Click any frame to zoom in.';
    } else {
      const f = DECK.frames[current];
      const zoom = Math.min(1.4, Math.max(0.9, window.innerWidth / 660));
      world.style.transform = 'scale(' + zoom + ') rotate(' + (-(f.rotationDeg || 0)) + 'deg) translate3d(' + (-f.x) + 'px,' + (-f.y) + 'px,0)';
      counter.textContent = (current + 1) + ' / ' + DECK.frames.length + ' · ' + f.title;
      notesText.textContent = f.speakerNotes || f.title;
    }
    updateParallax();
  }

  function focusFrame(idx) { current = idx; updateCamera(); }
  function goOverview() { current = -1; updateCamera(); }
  function next() { current = current < DECK.frames.length - 1 ? current + 1 : -1; updateCamera(); }
  function prev() { current = current > 0 ? current - 1 : (current === 0 ? -1 : DECK.frames.length - 1); updateCamera(); }

  document.getElementById('stage').addEventListener('pointermove', (e) => {
    pointerX = (e.clientX / window.innerWidth) - 0.5;
    pointerY = (e.clientY / window.innerHeight) - 0.5;
    updateParallax();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    if (e.key === 'Escape') { goOverview(); }
  });
  window.addEventListener('resize', updateCamera);
  updateCamera();
</script>
</body>
</html>`;
  triggerBlobDownload(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    `${slugifyFilename(deck.title, 'live-canvas')}.html`
  );
}

/* ---------- Slide Deck PDF Exporter ---------- */

export function exportPreziToPdf(deck: PreziDeck): void {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const [pr, pg, pb] = hexToRgb(deck.brand.primaryColor);

  // Title page
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, pageW, pageH, 'F');
  pdf.setFillColor(pr, pg, pb);
  pdf.rect(0, 0, pageW, 10, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(28);
  const titleLines = pdf.splitTextToSize(deck.title, pageW - 96);
  pdf.text(titleLines, 48, 130);

  if (deck.subtitle) {
    pdf.setTextColor(203, 213, 225);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(14);
    const subLines = pdf.splitTextToSize(deck.subtitle, pageW - 96);
    pdf.text(subLines, 48, 195);
  }

  // Topic pages
  deck.frames.forEach((frame, idx) => {
    pdf.addPage();
    pdf.setFillColor(pr, pg, pb);
    pdf.rect(0, 0, pageW, 8, 'F');

    pdf.setTextColor(pr, pg, pb);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text(`${String(idx + 1).padStart(2, '0')} · ${frame.kicker.toUpperCase()}`, 48, 48);

    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(22);
    const fTitle = pdf.splitTextToSize(frame.title, pageW - 96);
    pdf.text(fTitle, 48, 80);

    let y = 126;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(13);
    pdf.setTextColor(51, 65, 85);
    frame.bullets.forEach((bullet) => {
      const wrapped = pdf.splitTextToSize(`•  ${bullet}`, pageW - 120);
      pdf.text(wrapped, 54, y);
      y += wrapped.length * 18 + 8;
    });

    if (frame.calloutMetric) {
      y += 10;
      pdf.setFillColor(241, 245, 249);
      pdf.roundedRect(48, y, 260, 56, 8, 8, 'F');
      pdf.setTextColor(pr, pg, pb);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.text(frame.calloutMetric.value, 62, y + 26);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(71, 85, 105);
      pdf.text(frame.calloutMetric.label, 62, y + 44);
    }

    if (frame.speakerNotes) {
      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(9.5);
      const notesLines = pdf.splitTextToSize(`Notes: ${frame.speakerNotes}`, pageW - 96);
      pdf.text(notesLines.slice(0, 4), 48, pageH - 64);
    }
  });

  pdf.save(`${slugifyFilename(deck.title, 'live-canvas')}.pdf`);
}

/* ---------- All-Format Document Studio Exporters ---------- */

function structuredDocToMarkdown(docData: StructuredDocData): string {
  const parts: string[] = [`# ${docData.title}`];
  if (docData.subtitle) parts.push(`*${docData.subtitle}*`);
  if (docData.summary) parts.push(`> ${docData.summary}`);

  for (const sec of docData.sections) {
    parts.push(`## ${sec.heading}`);
    for (const p of sec.paragraphs) parts.push(p);
    if (sec.bullets?.length) {
      parts.push(sec.bullets.map((b) => `- ${b}`).join('\n'));
    }
    if (sec.checklist?.length) {
      parts.push(sec.checklist.map((c) => `- [ ] ${c.replace(/^\[Done\]\s*/i, '')}`).join('\n'));
    }
    if (sec.table && sec.table.headers.length > 0) {
      const head = `| ${sec.table.headers.join(' | ')} |`;
      const sep = `| ${sec.table.headers.map(() => '---').join(' | ')} |`;
      const rows = sec.table.rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
      parts.push(`${head}\n${sep}\n${rows}`);
    }
  }

  if (docData.sources?.length) {
    parts.push('## Sources');
    parts.push(docData.sources.map((s) => `- [${s.title}](${s.url})`).join('\n'));
  }

  return parts.join('\n\n');
}

function structuredDocToPlainText(docData: StructuredDocData): string {
  const lines: string[] = [docData.title.toUpperCase()];
  if (docData.subtitle) lines.push(docData.subtitle);
  if (docData.summary) lines.push(`\nSummary:\n${docData.summary}`);

  for (const sec of docData.sections) {
    lines.push(`\n=== ${sec.heading} ===`);
    sec.paragraphs.forEach((p) => lines.push(p));
    sec.bullets?.forEach((b) => lines.push(`* ${b}`));
    sec.checklist?.forEach((c) => lines.push(`[ ] ${c}`));
    if (sec.table) {
      lines.push(sec.table.headers.join('\t'));
      sec.table.rows.forEach((r) => lines.push(r.join('\t')));
    }
  }

  if (docData.sources?.length) {
    lines.push('\n=== Sources ===');
    docData.sources.forEach((s) => lines.push(`- ${s.title}: ${s.url}`));
  }

  return lines.join('\n');
}

function structuredDocToHtml(docData: StructuredDocData): string {
  const primary = docData.brand.primaryColor || '#0F52BA';
  const accent = docData.brand.accentColor || '#0D9488';
  const font = docData.brand.fontPairing || 'Outfit';

  const sectionsHtml = docData.sections
    .map((sec) => {
      const pHtml = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      const bHtml = sec.bullets?.length
        ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
        : '';
      const cHtml = sec.checklist?.length
        ? `<ul class="checklist">${sec.checklist.map((c) => `<li>☐ ${escapeHtml(c)}</li>`).join('')}</ul>`
        : '';
      const tHtml = sec.table
        ? `<table><thead><tr>${sec.table.headers
            .map((h) => `<th>${escapeHtml(h)}</th>`)
            .join('')}</tr></thead><tbody>${sec.table.rows
            .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table>`
        : '';
      return `<section><h2>${escapeHtml(sec.heading)}</h2>${pHtml}${bHtml}${cHtml}${tHtml}</section>`;
    })
    .join('');

  const sourcesHtml = docData.sources?.length
    ? `<section><h2>Sources</h2><ul>${docData.sources
        .map(
          (s) =>
            `<li><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
              s.title
            )}</a></li>`
        )
        .join('')}</ul></section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${escapeHtml(docData.title)}</title>
<style>
  body { font-family: "DM Sans", system-ui, -apple-system, sans-serif; color: #0F172A; background: #F8FAFC; margin: 0; padding: 32px 16px; line-height: 1.65; }
  main { max-width: 820px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-top: 6px solid ${escapeHtml(primary)}; border-radius: 14px; padding: 40px; }
  h1, h2 { font-family: "${escapeHtml(font)}", system-ui, sans-serif; color: #0F172A; }
  h1 { font-size: 28px; margin: 0 0 6px; }
  h2 { font-size: 19px; margin: 28px 0 10px; color: ${escapeHtml(primary)}; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; }
  .subtitle { color: #475569; margin: 0 0 18px; font-size: 15px; }
  .summary { background: #F1F5F9; border-left: 4px solid ${escapeHtml(accent)}; padding: 14px 18px; border-radius: 8px; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 14px; }
  th, td { border: 1px solid #CBD5E1; padding: 8px 10px; text-align: left; }
  th { background: #F1F5F9; font-weight: 600; }
  .checklist { list-style: none; padding-left: 4px; }
  footer { margin-top: 32px; padding-top: 14px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; }
</style>
</head>
<body>
  <main>
    ${docData.brand.logoDataUrl ? `<img src="${docData.brand.logoDataUrl}" alt="Brand logo" style="height:40px;margin-bottom:14px;" />` : ''}
    <h1>${escapeHtml(docData.title)}</h1>
    ${docData.subtitle ? `<p class="subtitle">${escapeHtml(docData.subtitle)}</p>` : ''}
    ${docData.summary ? `<div class="summary">${escapeHtml(docData.summary)}</div>` : ''}
    ${sectionsHtml}
    ${sourcesHtml}
    <footer>${escapeHtml(docData.workspaceName || 'ONENU')}${docData.brand.tagline ? ` · ${escapeHtml(docData.brand.tagline)}` : ''}</footer>
  </main>
</body>
</html>`;
}

async function exportDocToWordDocx(docData: StructuredDocData): Promise<void> {
  const primaryHex = stripHexHash(docData.brand.primaryColor, '0F52BA');
  const children: Array<Paragraph | Table> = [];

  children.push(
    new Paragraph({
      text: docData.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    })
  );

  if (docData.subtitle || docData.brand.tagline) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: docData.subtitle || docData.brand.tagline,
            color: '475569',
            italics: true,
            size: 22,
          }),
        ],
        spacing: { after: 220 },
      })
    );
  }

  if (docData.summary) {
    children.push(
      new Paragraph({
        shading: { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' },
        children: [new TextRun({ text: docData.summary, size: 22, color: '1E293B' })],
        spacing: { before: 80, after: 240 },
      })
    );
  }

  for (const sec of docData.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({
            text: sec.heading,
            bold: true,
            color: primaryHex,
            size: 28,
          }),
        ],
      })
    );

    for (const p of sec.paragraphs) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: p, size: 22, color: '1E293B' })],
          spacing: { after: 120 },
        })
      );
    }

    if (sec.bullets?.length) {
      for (const b of sec.bullets) {
        children.push(
          new Paragraph({
            text: b,
            bullet: { level: 0 },
            spacing: { after: 70 },
          })
        );
      }
    }

    if (sec.checklist?.length) {
      for (const item of sec.checklist) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: `☐  ${item}`, size: 22 })],
            spacing: { after: 70 },
          })
        );
      }
    }

    if (sec.table && sec.table.headers.length > 0) {
      const headerRow = new TableRow({
        children: sec.table.headers.map(
          (h) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: 'EFF6FF', color: 'auto' },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: h, bold: true, color: primaryHex, size: 20 })],
                }),
              ],
            })
        ),
      });
      const bodyRows = sec.table.rows.map(
        (r) =>
          new TableRow({
            children: sec.table!.headers.map((_, ci) =>
              new TableCell({
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: String(r[ci] ?? ''), size: 20 })],
                  }),
                ],
              })
            ),
          })
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
            insideVertical: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
          },
          rows: [headerRow, ...bodyRows],
        })
      );
      children.push(new Paragraph({ text: '', spacing: { after: 120 } }));
    }
  }

  if (docData.sources?.length) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 100 },
        children: [new TextRun({ text: 'Verified Sources', bold: true, color: primaryHex, size: 26 })],
      })
    );
    for (const s of docData.sources) {
      children.push(
        new Paragraph({
          text: `${s.title} (${s.url})`,
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
      );
    }
  }

  if (docData.brand.tagline) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 280 },
        children: [new TextRun({ text: docData.brand.tagline, size: 18, color: '64748B' })],
      })
    );
  }

  const wordDoc = new Document({
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(wordDoc);
  triggerBlobDownload(blob, `${slugifyFilename(docData.title, 'onenu-document')}.docx`);
}

function exportDocToPdf(docData: StructuredDocData): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const [pr, pg, pb] = hexToRgb(docData.brand.primaryColor);
  const margin = 48;
  const maxW = pageW - margin * 2;
  let y = 56;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageH - 52) {
      pdf.addPage();
      y = 54;
    }
  };

  pdf.setFillColor(pr, pg, pb);
  pdf.rect(0, 0, pageW, 8, 'F');

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(22);
  const titleLines = pdf.splitTextToSize(docData.title, maxW);
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 26 + 6;

  if (docData.summary) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(71, 85, 105);
    const sumLines = pdf.splitTextToSize(docData.summary, maxW);
    pdf.text(sumLines, margin, y);
    y += sumLines.length * 16 + 14;
  }

  for (const sec of docData.sections) {
    ensureSpace(50);
    pdf.setTextColor(pr, pg, pb);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    const headLines = pdf.splitTextToSize(sec.heading, maxW);
    pdf.text(headLines, margin, y);
    y += headLines.length * 18 + 6;

    pdf.setTextColor(30, 41, 59);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);

    for (const p of sec.paragraphs) {
      const pLines = pdf.splitTextToSize(p, maxW);
      ensureSpace(pLines.length * 15 + 8);
      pdf.text(pLines, margin, y);
      y += pLines.length * 15 + 8;
    }

    sec.bullets?.forEach((b) => {
      const bLines = pdf.splitTextToSize(`•  ${b}`, maxW - 14);
      ensureSpace(bLines.length * 15 + 4);
      pdf.text(bLines, margin + 8, y);
      y += bLines.length * 15 + 4;
    });

    sec.checklist?.forEach((c) => {
      const cLines = pdf.splitTextToSize(`[ ] ${c}`, maxW - 14);
      ensureSpace(cLines.length * 15 + 4);
      pdf.text(cLines, margin + 8, y);
      y += cLines.length * 15 + 4;
    });

    if (sec.table && sec.table.headers.length > 0) {
      ensureSpace(40);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      const headerRow = sec.table.headers.join('  |  ');
      pdf.text(pdf.splitTextToSize(headerRow, maxW), margin, y);
      y += 16;
      pdf.setFont('helvetica', 'normal');
      sec.table.rows.forEach((row) => {
        const line = pdf.splitTextToSize(row.join('  |  '), maxW);
        ensureSpace(line.length * 14 + 4);
        pdf.text(line, margin, y);
        y += line.length * 14 + 4;
      });
      y += 6;
    }

    y += 8;
  }

  if (docData.sources?.length) {
    ensureSpace(50);
    pdf.setTextColor(pr, pg, pb);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text('Sources', margin, y);
    y += 18;
    pdf.setTextColor(51, 65, 85);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    docData.sources.forEach((s) => {
      const lines = pdf.splitTextToSize(`• ${s.title} — ${s.url}`, maxW);
      ensureSpace(lines.length * 13 + 4);
      pdf.text(lines, margin, y);
      y += lines.length * 13 + 4;
    });
  }

  pdf.save(`${slugifyFilename(docData.title, 'onenu-document')}.pdf`);
}

function exportDocToSpreadsheet(docData: StructuredDocData, format: 'xlsx' | 'csv'): void {
  const wb = XLSX.utils.book_new();
  const outlineRows: string[][] = [
    ['Section', 'Type', 'Content'],
    ['Title', 'Meta', docData.title],
    ['Summary', 'Meta', docData.summary],
  ];

  let sheetCounter = 1;
  for (const sec of docData.sections) {
    sec.paragraphs.forEach((p) => outlineRows.push([sec.heading, 'Paragraph', p]));
    sec.bullets?.forEach((b) => outlineRows.push([sec.heading, 'Bullet', b]));
    sec.checklist?.forEach((c) => outlineRows.push([sec.heading, 'Checklist', c]));
    if (sec.table && sec.table.headers.length > 0) {
      const sheetName = `${sec.heading.replace(/[\\/?*[\]:]/g, '').slice(0, 24) || `Table_${sheetCounter}`}_${sheetCounter}`;
      sheetCounter++;
      const ws = XLSX.utils.aoa_to_sheet([sec.table.headers, ...sec.table.rows]);
      XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    }
    if (sec.visual?.labels?.length && sec.visual.series?.length) {
      const headers = ['Label', ...sec.visual.series.map((s) => s.name)];
      const rows = sec.visual.labels.map((lbl, idx) => [
        lbl,
        ...sec.visual!.series!.map((s) => s.values[idx] ?? 0),
      ]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, `Chart_${sheetCounter++}`.slice(0, 31));
    }
  }

  const outlineSheet = XLSX.utils.aoa_to_sheet(outlineRows);
  XLSX.utils.book_append_sheet(wb, outlineSheet, 'Document Outline');

  if (format === 'csv') {
    const firstTableSec = docData.sections.find((s) => s.table && s.table.headers.length > 0);
    const targetSheet = firstTableSec
      ? XLSX.utils.aoa_to_sheet([firstTableSec.table!.headers, ...firstTableSec.table!.rows])
      : outlineSheet;
    const csv = XLSX.utils.sheet_to_csv(targetSheet);
    triggerBlobDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `${slugifyFilename(docData.title, 'onenu-data')}.csv`
    );
    return;
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  triggerBlobDownload(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `${slugifyFilename(docData.title, 'onenu-workbook')}.xlsx`
  );
}

export async function exportStructuredDoc(
  docData: StructuredDocData,
  format: DocumentExportFormat
): Promise<void> {
  const baseName = slugifyFilename(docData.title, 'onenu-document');

  switch (format) {
    case 'docx':
      await exportDocToWordDocx(docData);
      break;
    case 'pdf':
      exportDocToPdf(docData);
      break;
    case 'xlsx':
    case 'csv':
      exportDocToSpreadsheet(docData, format);
      break;
    case 'html':
      triggerBlobDownload(
        new Blob([structuredDocToHtml(docData)], { type: 'text/html;charset=utf-8' }),
        `${baseName}.html`
      );
      break;
    case 'md':
      triggerBlobDownload(
        new Blob([structuredDocToMarkdown(docData)], { type: 'text/markdown;charset=utf-8' }),
        `${baseName}.md`
      );
      break;
    case 'txt':
      triggerBlobDownload(
        new Blob([structuredDocToPlainText(docData)], { type: 'text/plain;charset=utf-8' }),
        `${baseName}.txt`
      );
      break;
  }
}
