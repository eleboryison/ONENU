import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSavedUserApiKeys } from '../utils/byok';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Clock,
  Compass,
  Download,
  FileDown,
  Globe,
  ImagePlus,
  Layers,
  Mic,
  MicOff,
  Palette,
  Pause,
  Pencil,
  Play,
  Presentation,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  SunMedium,
  Volume2,
  X,
  Copy,
  FileSpreadsheet,
  FileText,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  exportPreziToInteractiveHtml,
  exportPreziToPdf,
  exportPreziToPptx,
  exportStructuredDoc,
  markdownToStructuredDoc,
  stripMarkdownSymbols,
} from '../services/exporters';
import { MarkdownContent } from './MarkdownContent';
import type {
  ChatImage,
  PreziDeck,
  PreziFrame,
  PreziSubtopic,
  PreziThemeId,
  SlideDetailView,
  StudioHistoryItem,
  WorkspaceBrandKit,
} from '../types/chat';
import {
  GEMINI_VOICES,
  getSavedGeminiVoice,
  playGeminiSpeech,
  prefetchGeminiSpeech,
  saveGeminiVoice,
  stopGeminiSpeech,
  unlockGeminiAudio,
  type GeminiVoiceName,
} from '../utils/geminiVoice';
import { fileToChatImage } from '../utils/media';
import { SlideDetailExplorer } from './SlideDetailExplorer';
import { StudioHistoryPanel } from './StudioHistoryPanel';
import { VisualBlockRenderer } from './VisualBlockRenderer';
import {
  LiveCanvasSceneLayer,
  ScenePickerPopover,
  matchSceneToTopic,
  type LiveSceneId,
} from './LiveCanvasScenes';

class DetailErrorBoundary extends React.Component<
  { children: React.ReactNode; onBack: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onBack: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 p-6 text-center space-y-4 shadow-2xl">
            <h3 className="font-display text-lg font-semibold">Node view recovered safely</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Something went sideways opening this node detail. Your Live Canvas deck is safe and unchanged.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onBack();
              }}
              className="min-h-[40px] px-5 rounded-xl bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors"
            >
              Back to canvas
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface PreziStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDeck: PreziDeck | null;
  brandKit: WorkspaceBrandKit;
  workspaceId?: string;
  workspaceName?: string;
  historyItems: StudioHistoryItem[];
  onSaveHistory: (item: StudioHistoryItem) => void;
  onDeleteHistory: (itemId: string) => void;
  onDeckChange?: (deck: PreziDeck) => void;
  onShareDeck?: (deck: PreziDeck) => void;
  onSendToDocStudio?: (title: string, sourceText: string) => void;
  onNotify?: (msg: string) => void;
}

interface RehearsalFeedback {
  wpm: number;
  paceNote: string;
  strengths: string[];
  improvements: string[];
  nextCue: string;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface ThemePalette {
  id: PreziThemeId;
  label: string;
  swatch: string;
  stageBg: string;
  dotColor: string;
  orbA: string;
  orbB: string;
  headerBg: string;
  headerBorder: string;
  textPrimary: string;
  textMuted: string;
  cardBg: string;
  cardBorder: string;
  hubBg: string;
  subBg: string;
  pathInactive: string;
  pathActive: string;
  accentFallback: string;
  footerBg: string;
  bulletBg: string;
  bulletActiveBg: string;
  bulletText: string;
  isLight: boolean;
}

const PREZI_THEMES: Record<PreziThemeId, ThemePalette> = {
  'obsidian-cinema': {
    id: 'obsidian-cinema',
    label: 'Obsidian Cinema',
    swatch: 'linear-gradient(135deg, #090E1A 0%, #1D4ED8 100%)',
    stageBg: 'radial-gradient(circle at 50% 42%, #17233C 0%, #070B14 78%)',
    dotColor: 'rgba(148, 163, 184, 0.34)',
    orbA: 'rgba(59, 130, 246, 0.36)',
    orbB: 'rgba(45, 212, 191, 0.28)',
    headerBg: 'bg-[#0B111E]/95',
    headerBorder: 'border-slate-800/90',
    textPrimary: 'text-slate-50',
    textMuted: 'text-slate-400',
    cardBg: 'rgba(13, 20, 36, 0.96)',
    cardBorder: 'rgba(148, 163, 184, 0.24)',
    hubBg: 'rgba(12, 18, 34, 0.92)',
    subBg: 'rgba(16, 26, 48, 0.98)',
    pathInactive: 'rgba(148, 163, 184, 0.24)',
    pathActive: '#60A5FA',
    accentFallback: '#60A5FA',
    footerBg: 'bg-[#0B111E]/95',
    bulletBg: 'rgba(255, 255, 255, 0.03)',
    bulletActiveBg: 'rgba(96, 165, 250, 0.16)',
    bulletText: 'text-slate-200',
    isLight: false,
  },
  'editorial-light': {
    id: 'editorial-light',
    label: 'Editorial Light',
    swatch: 'linear-gradient(135deg, #F8FAFC 0%, #0F52BA 100%)',
    stageBg: 'radial-gradient(circle at 50% 40%, #FFFFFF 0%, #E8EEF5 82%)',
    dotColor: 'rgba(15, 23, 42, 0.2)',
    orbA: 'rgba(15, 82, 186, 0.22)',
    orbB: 'rgba(14, 165, 233, 0.2)',
    headerBg: 'bg-white/95',
    headerBorder: 'border-slate-200',
    textPrimary: 'text-slate-900',
    textMuted: 'text-slate-500',
    cardBg: 'rgba(255, 255, 255, 0.97)',
    cardBorder: 'rgba(15, 23, 42, 0.14)',
    hubBg: 'rgba(255, 255, 255, 0.94)',
    subBg: 'rgba(248, 250, 252, 0.99)',
    pathInactive: 'rgba(100, 116, 139, 0.26)',
    pathActive: '#0F52BA',
    accentFallback: '#0F52BA',
    footerBg: 'bg-white/95',
    bulletBg: 'rgba(15, 23, 42, 0.025)',
    bulletActiveBg: 'rgba(15, 82, 186, 0.1)',
    bulletText: 'text-slate-700',
    isLight: true,
  },
  'warm-documentary': {
    id: 'warm-documentary',
    label: 'Warm Documentary',
    swatch: 'linear-gradient(135deg, #1E1612 0%, #D97706 100%)',
    stageBg: 'radial-gradient(circle at 50% 40%, #2C211B 0%, #130E0B 80%)',
    dotColor: 'rgba(251, 191, 36, 0.28)',
    orbA: 'rgba(217, 119, 6, 0.36)',
    orbB: 'rgba(244, 63, 94, 0.24)',
    headerBg: 'bg-[#17110E]/95',
    headerBorder: 'border-amber-900/40',
    textPrimary: 'text-amber-50',
    textMuted: 'text-amber-200/60',
    cardBg: 'rgba(29, 22, 18, 0.96)',
    cardBorder: 'rgba(251, 191, 36, 0.22)',
    hubBg: 'rgba(24, 18, 15, 0.92)',
    subBg: 'rgba(38, 28, 22, 0.98)',
    pathInactive: 'rgba(251, 191, 36, 0.2)',
    pathActive: '#F59E0B',
    accentFallback: '#F59E0B',
    footerBg: 'bg-[#17110E]/95',
    bulletBg: 'rgba(254, 243, 199, 0.03)',
    bulletActiveBg: 'rgba(245, 158, 11, 0.18)',
    bulletText: 'text-amber-100/90',
    isLight: false,
  },
  'bold-keynote': {
    id: 'bold-keynote',
    label: 'Bold Keynote',
    swatch: 'linear-gradient(135deg, #140928 0%, #EC4899 100%)',
    stageBg: 'radial-gradient(circle at 50% 42%, #241345 0%, #090413 80%)',
    dotColor: 'rgba(196, 181, 253, 0.32)',
    orbA: 'rgba(236, 72, 153, 0.34)',
    orbB: 'rgba(124, 58, 237, 0.38)',
    headerBg: 'bg-[#0E071D]/95',
    headerBorder: 'border-violet-900/50',
    textPrimary: 'text-white',
    textMuted: 'text-violet-200/65',
    cardBg: 'rgba(22, 11, 44, 0.96)',
    cardBorder: 'rgba(196, 181, 253, 0.24)',
    hubBg: 'rgba(18, 9, 36, 0.94)',
    subBg: 'rgba(32, 15, 62, 0.98)',
    pathInactive: 'rgba(196, 181, 253, 0.22)',
    pathActive: '#F472B6',
    accentFallback: '#F472B6',
    footerBg: 'bg-[#0E071D]/95',
    bulletBg: 'rgba(255, 255, 255, 0.04)',
    bulletActiveBg: 'rgba(244, 114, 182, 0.18)',
    bulletText: 'text-violet-100',
    isLight: false,
  },
};

const THEME_LIST: ThemePalette[] = [
  PREZI_THEMES['obsidian-cinema'],
  PREZI_THEMES['editorial-light'],
  PREZI_THEMES['warm-documentary'],
  PREZI_THEMES['bold-keynote'],
];

/**
 * Ensures frames are always generously separated on the expansive world canvas,
 * even for older decks that were saved with compact coordinates.
 */
function ensureSpaciousFrames(frames: PreziFrame[]): PreziFrame[] {
  if (frames.length === 0) return frames;
  let maxRadius = 0;
  for (const f of frames) {
    maxRadius = Math.max(maxRadius, Math.hypot(f.x || 0, f.y || 0));
  }
  if (maxRadius >= 950) return frames;

  const tilts = [-8, 5, -5, 7, -6, 4, -7, 6];
  const scales = [1, 0.96, 1.04, 0.98];
  const n = frames.length;
  return frames.map((f, i) => {
    const angle = -Math.PI * 0.72 + (i * (Math.PI * 2)) / Math.max(n, 1);
    const radiusX = i % 2 === 0 ? 1280 : 1580;
    const radiusY = i % 2 === 0 ? 790 : 1010;
    return {
      ...f,
      x: Math.round(Math.cos(angle) * radiusX),
      y: Math.round(Math.sin(angle) * radiusY),
      rotationDeg: tilts[i % tilts.length],
      scale: scales[i % scales.length],
    };
  });
}

/** Computes world offset for a nested subtopic bubble orbiting beside its parent frame */
function getSubtopicOffset(subIndex: number, total: number, hasVisual: boolean): { dx: number; dy: number } {
  const baseRadiusX = hasVisual ? 430 : 395;
  const baseRadiusY = hasVisual ? 255 : 225;
  if (total === 1) return { dx: baseRadiusX, dy: 0 };
  if (total === 2) {
    return subIndex === 0
      ? { dx: baseRadiusX, dy: -110 }
      : { dx: baseRadiusX, dy: 120 };
  }
  const positions = [
    { dx: baseRadiusX, dy: -155 },
    { dx: baseRadiusX + 40, dy: 25 },
    { dx: baseRadiusX - 10, dy: 205 },
  ];
  return positions[subIndex % positions.length] ?? { dx: baseRadiusX, dy: baseRadiusY };
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
  rotate: number;
  durationMs: number;
  easing: string;
}

const OVERVIEW_FALLBACK_CAM: CameraState = {
  x: 0,
  y: 0,
  zoom: 0.28,
  rotate: 0,
  durationMs: 900,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
};

export function PreziStudioModal({
  isOpen,
  onClose,
  initialDeck,
  brandKit,
  workspaceId = 'general',
  workspaceName,
  historyItems,
  onSaveHistory,
  onDeleteHistory,
  onDeckChange,
  onShareDeck,
  onSendToDocStudio,
  onNotify,
}: PreziStudioModalProps) {
  const [deck, setDeck] = useState<PreziDeck | null>(initialDeck);
  const [selectedTheme, setSelectedTheme] = useState<PreziThemeId>(
    initialDeck?.theme || 'obsidian-cinema'
  );
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>(() =>
    getSavedGeminiVoice()
  );

  // Navigation: activeIndex === -1 is the wide constellation overview.
  // activeSubIndex !== null is Level 3 deep zoom inside a frame's sub-topic.
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [activeSubIndex, setActiveSubIndex] = useState<number | null>(null);
  const [isTransitioningLeg, setIsTransitioningLeg] = useState(false);

  const [promptInput, setPromptInput] = useState('');
  const [slideCount, setSlideCount] = useState(6);
  const [atmosphereLevel, setAtmosphereLevel] = useState(10);
  const [snapImages, setSnapImages] = useState<ChatImage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<'slides' | 'polished' | 'report' | 'transcript'>('slides');
  const [slideKey, setSlideKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  // Strip raw markdown symbols (**, *, ##, etc.) cleanly from display strings
  const cleanDisplayText = useCallback((text?: string | null): string => {
    if (!text) return '';
    return stripMarkdownSymbols(text);
  }, []);

  // Camera state driving two-stage Prezi flight choreography
  const [camera, setCamera] = useState<CameraState>(OVERVIEW_FALLBACK_CAM);
  const flightTimerRef = useRef<number | null>(null);

  // Gemini Voice Auto-Pilot Narrator state
  const [autoPilot, setAutoPilot] = useState(false);
  const [narratorState, setNarratorState] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const [highlightedBullet, setHighlightedBullet] = useState<number>(-1);
  const autoPilotRef = useRef(false);
  const bulletTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  // Immersive clickable line-detail explorer state
  const [detailLineIndex, setDetailLineIndex] = useState<number | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailSpeechState, setDetailSpeechState] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const detailReqSeqRef = useRef(0);

  // Rehearsal Coach state
  const [rehearseOpen, setRehearseOpen] = useState(false);
  const [isRehearsing, setIsRehearsing] = useState(false);
  const [rehearsalTranscript, setRehearsalTranscript] = useState('');
  const [rehearsalStartedAt, setRehearsalStartedAt] = useState<number>(0);
  const [rehearsalElapsed, setRehearsalElapsed] = useState(0);
  const [isScoringRehearsal, setIsScoringRehearsal] = useState(false);
  const [rehearsalFeedback, setRehearsalFeedback] = useState<RehearsalFeedback | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 1100, height: 680 });
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);
  const genAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const rehearseAbortRef = useRef<AbortController | null>(null);
  const bulletNavTimerRef = useRef<number | null>(null);

  const themePalette = PREZI_THEMES[deck?.theme || selectedTheme] || PREZI_THEMES['obsidian-cinema'];
  const spaciousFrames = useMemo(() => ensureSpaciousFrames(deck?.frames || []), [deck?.frames]);

  const activeFrame = useMemo(() => {
    if (activeIndex < 0 || activeIndex >= spaciousFrames.length) return null;
    return spaciousFrames[activeIndex];
  }, [spaciousFrames, activeIndex]);

  const activeSubtopic: PreziSubtopic | null = useMemo(() => {
    if (!activeFrame || activeSubIndex === null || !activeFrame.subtopics) return null;
    return activeFrame.subtopics[activeSubIndex] ?? null;
  }, [activeFrame, activeSubIndex]);

  const polishedDocText = useMemo(() => {
    if (!deck) return '';
    if (deck.polishedDoc?.trim()) return deck.polishedDoc.trim();
    const parts: string[] = [];
    parts.push(`# ${cleanDisplayText(deck.title)}`);
    if (deck.subtitle) {
      parts.push(`*${cleanDisplayText(deck.subtitle)}*`);
    }
    if (deck.overviewNote) {
      parts.push(`> **Executive Summary:** ${cleanDisplayText(deck.overviewNote)}`);
    }
    deck.frames.forEach((frame, idx) => {
      parts.push(
        `\n## ${String(idx + 1).padStart(2, '0')}. ${cleanDisplayText(frame.kicker ? `${frame.kicker}: ` : '')}${cleanDisplayText(frame.title)}`
      );
      if (frame.bullets.length > 0) {
        parts.push(frame.bullets.map((b) => `- ${cleanDisplayText(b)}`).join('\n'));
      }
      if (frame.calloutMetric) {
        parts.push(
          `**Key Metric:** ${cleanDisplayText(frame.calloutMetric.value)} — ${cleanDisplayText(frame.calloutMetric.label)}`
        );
      }
      if (frame.subtopics?.length) {
        frame.subtopics.forEach((st) => {
          parts.push(
            `### ${cleanDisplayText(st.label)}: ${cleanDisplayText(st.headline)}\n${cleanDisplayText(st.detail)}`
          );
        });
      }
      if (frame.speakerNotes) {
        parts.push(`*Key Discussion & Context:* ${cleanDisplayText(frame.speakerNotes)}`);
      }
    });
    parts.push(
      `\n## Strategic Takeaways & Closing\n- Comprehensive spatial delivery structured across ${deck.frames.length} core themes.\n- Ready for stakeholder alignment, strategic planning, and presentation delivery.`
    );
    return parts.join('\n\n');
  }, [cleanDisplayText, deck]);

  const reportOverviewText = useMemo(() => {
    if (!deck) return '';
    if (deck.reportOverview?.trim()) return deck.reportOverview.trim();
    const dateStr = new Date(deck.createdAt || Date.now()).toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const parts: string[] = [];
    parts.push(`# ${cleanDisplayText(deck.title)} — Executive Report & Minutes`);
    parts.push(
      `**Date:** ${dateStr}  |  **Workspace:** ${workspaceName || 'General Workspace'}  |  **Topics:** ${deck.frames.length}`
    );
    parts.push(
      `\n## Executive Summary\n${cleanDisplayText(deck.overviewNote || deck.subtitle || 'Executive overview and strategic synthesis.')}`
    );

    parts.push(`\n## Key Agenda & Discussion Topics`);
    deck.frames.forEach((frame, idx) => {
      parts.push(
        `### Topic ${idx + 1}: ${cleanDisplayText(frame.title)} (${cleanDisplayText(frame.kicker)})\n${frame.bullets
          .map((b) => `- ${cleanDisplayText(b)}`)
          .join('\n')}${frame.calloutMetric ? `\n- *Metric Highlight:* ${cleanDisplayText(frame.calloutMetric.value)} (${cleanDisplayText(frame.calloutMetric.label)})` : ''}`
      );
    });

    parts.push(
      `\n## Action Items & Next Steps\n- [ ] Review ${cleanDisplayText(deck.title)} recommendations with key stakeholders\n- [ ] Finalize implementation timelines for high-priority initiatives\n- [ ] Distribute executive report and spatial canvas to attendees`
    );
    return parts.join('\n\n');
  }, [cleanDisplayText, deck, workspaceName]);

  const originalTranscriptText = useMemo(() => {
    if (!deck) return '';
    if (deck.originalTranscript?.trim()) return deck.originalTranscript.trim();
    const parts: string[] = [];
    parts.push(`# Original Speaker Transcript — ${cleanDisplayText(deck.title)}`);
    parts.push(`*Recorded narrative and speaker script timeline for "${cleanDisplayText(deck.title)}"*\n`);
    if (deck.overviewNote) {
      parts.push(`**[00:00 - Introduction]**\n${cleanDisplayText(deck.overviewNote)}`);
    }
    deck.frames.forEach((frame, idx) => {
      const min = String(idx + 1).padStart(2, '0');
      parts.push(
        `**[${min}:00 - Topic ${idx + 1}: ${cleanDisplayText(frame.title)}]**\n${cleanDisplayText(frame.speakerNotes || frame.bullets.join('. '))}`
      );
      if (frame.subtopics?.length) {
        frame.subtopics.forEach((st) => {
          parts.push(`*Deep Dive (${cleanDisplayText(st.label)}):* "${cleanDisplayText(st.detail)}"`);
        });
      }
    });
    return parts.join('\n\n');
  }, [cleanDisplayText, deck]);

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      try {
        navigator.clipboard.writeText(text);
        setCopiedSection(label);
        onNotify?.(`Copied ${label} to clipboard`);
        setTimeout(() => setCopiedSection(null), 2000);
      } catch {
        onNotify?.('Could not copy to clipboard');
      }
    },
    [onNotify]
  );

  const handleDownloadPolishedDocx = useCallback(async () => {
    if (!deck) return;
    try {
      const structured = markdownToStructuredDoc(
        `${deck.title} — Polished Document`,
        polishedDocText,
        brandKit,
        workspaceName
      );
      await exportStructuredDoc(structured, 'docx');
      onNotify?.('Downloaded Polished Document (.docx)');
    } catch {
      onNotify?.('Failed to export Word document');
    }
  }, [brandKit, deck, onNotify, polishedDocText, workspaceName]);

  const handleDownloadPolishedPdf = useCallback(async () => {
    if (!deck) return;
    try {
      const structured = markdownToStructuredDoc(
        `${deck.title} — Polished Document`,
        polishedDocText,
        brandKit,
        workspaceName
      );
      await exportStructuredDoc(structured, 'pdf');
      onNotify?.('Downloaded Polished Document (PDF)');
    } catch {
      onNotify?.('Failed to export PDF');
    }
  }, [brandKit, deck, onNotify, polishedDocText, workspaceName]);

  const handleDownloadReportDocx = useCallback(async () => {
    if (!deck) return;
    try {
      const structured = markdownToStructuredDoc(
        `${deck.title} — Report Overview`,
        reportOverviewText,
        brandKit,
        workspaceName
      );
      await exportStructuredDoc(structured, 'docx');
      onNotify?.('Downloaded Report Overview (.docx)');
    } catch {
      onNotify?.('Failed to export Word report');
    }
  }, [brandKit, deck, onNotify, reportOverviewText, workspaceName]);

  const handleDownloadReportPdf = useCallback(async () => {
    if (!deck) return;
    try {
      const structured = markdownToStructuredDoc(
        `${deck.title} — Report Overview`,
        reportOverviewText,
        brandKit,
        workspaceName
      );
      await exportStructuredDoc(structured, 'pdf');
      onNotify?.('Downloaded Report Overview (PDF)');
    } catch {
      onNotify?.('Failed to export PDF report');
    }
  }, [brandKit, deck, onNotify, reportOverviewText, workspaceName]);

  const handleDownloadTranscriptDocx = useCallback(async () => {
    if (!deck) return;
    try {
      const structured = markdownToStructuredDoc(
        `${deck.title} — Original Transcript`,
        originalTranscriptText,
        brandKit,
        workspaceName
      );
      await exportStructuredDoc(structured, 'docx');
      onNotify?.('Downloaded Original Transcript (.docx)');
    } catch {
      onNotify?.('Failed to export Word transcript');
    }
  }, [brandKit, deck, onNotify, originalTranscriptText, workspaceName]);

  const handleDownloadTranscriptPdf = useCallback(async () => {
    if (!deck) return;
    try {
      const structured = markdownToStructuredDoc(
        `${deck.title} — Original Transcript`,
        originalTranscriptText,
        brandKit,
        workspaceName
      );
      await exportStructuredDoc(structured, 'pdf');
      onNotify?.('Downloaded Original Transcript (PDF)');
    } catch {
      onNotify?.('Failed to export PDF transcript');
    }
  }, [brandKit, deck, onNotify, originalTranscriptText, workspaceName]);

  const worldBounds = useMemo(() => {
    if (spaciousFrames.length === 0) {
      return { width: 3800, height: 2600 };
    }
    let maxX = 1200;
    let maxY = 820;
    for (const f of spaciousFrames) {
      maxX = Math.max(maxX, Math.abs(f.x) + 600);
      maxY = Math.max(maxY, Math.abs(f.y) + 460);
    }
    return { width: maxX * 2, height: maxY * 2 };
  }, [spaciousFrames]);

  const computeOverviewCam = useCallback((): CameraState => {
    const fitX = stageSize.width / worldBounds.width;
    const fitY = stageSize.height / worldBounds.height;
    const zoom = Math.max(0.18, Math.min(0.42, Math.min(fitX, fitY) * 0.94));
    return {
      x: 0,
      y: 0,
      zoom,
      rotate: 0,
      durationMs: 880,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    };
  }, [stageSize.height, stageSize.width, worldBounds.height, worldBounds.width]);

  const computeFrameCam = useCallback(
    (frame: PreziFrame): CameraState => {
      const cardWidth = frame.visual ? 600 : 520;
      const baseZoom = Math.min(stageSize.width / (cardWidth + 240), stageSize.height / 540);
      const zoom = Math.max(0.68, Math.min(1.18, baseZoom));
      return {
        x: frame.x,
        y: frame.y,
        zoom,
        rotate: -(frame.rotationDeg || 0),
        durationMs: 820,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      };
    },
    [stageSize.height, stageSize.width]
  );

  const computeSubtopicCam = useCallback(
    (frame: PreziFrame, subIdx: number): CameraState => {
      const subs = frame.subtopics || [];
      const offset = getSubtopicOffset(subIdx, subs.length, Boolean(frame.visual));
      const rad = ((frame.rotationDeg || 0) * Math.PI) / 180;
      const rx = offset.dx * Math.cos(rad) - offset.dy * Math.sin(rad);
      const ry = offset.dx * Math.sin(rad) + offset.dy * Math.cos(rad);
      const zoom = Math.max(1.25, Math.min(1.72, Math.min(stageSize.width / 460, stageSize.height / 360)));
      return {
        x: frame.x + rx,
        y: frame.y + ry,
        zoom,
        rotate: -(frame.rotationDeg || 0) * 0.65,
        durationMs: 740,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      };
    },
    [stageSize.height, stageSize.width]
  );

  const clearNarrationTimers = useCallback(() => {
    if (bulletTimerRef.current !== null) {
      window.clearInterval(bulletTimerRef.current);
      bulletTimerRef.current = null;
    }
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  const stopNarration = useCallback(() => {
    setAutoPilot(false);
    autoPilotRef.current = false;
    setNarratorState('idle');
    setHighlightedBullet(-1);
    clearNarrationTimers();
    stopGeminiSpeech();
  }, [clearNarrationTimers]);

  // Two-stage Prezi flight navigation
  const flyToFrame = useCallback(
    (nextIdx: number, subIdx: number | null = null) => {
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }

      const prevIdx = activeIndex;
      const prevSub = activeSubIndex;

      if (nextIdx < 0 || nextIdx >= spaciousFrames.length) {
        setActiveIndex(-1);
        setActiveSubIndex(null);
        setIsTransitioningLeg(false);
        setCamera(computeOverviewCam());
        return;
      }

      const targetFrame = spaciousFrames[nextIdx];

      // Deep zoom within the same frame into/out of a nested subtopic
      if (prevIdx === nextIdx && (subIdx !== null || prevSub !== null)) {
        setActiveSubIndex(subIdx);
        setIsTransitioningLeg(false);
        setCamera(
          subIdx !== null
            ? computeSubtopicCam(targetFrame, subIdx)
            : computeFrameCam(targetFrame)
        );
        return;
      }

      // Dramatic two-stage swoop when hopping between distinct topics
      if (prevIdx >= 0 && prevIdx !== nextIdx && spaciousFrames[prevIdx]) {
        const fromFrame = spaciousFrames[prevIdx];
        const midX = (fromFrame.x + targetFrame.x) / 2;
        const midY = (fromFrame.y + targetFrame.y) / 2;
        const dist = Math.hypot(targetFrame.x - fromFrame.x, targetFrame.y - fromFrame.y);
        const pullZoom = Math.max(0.22, Math.min(0.46, 520 / Math.max(dist, 900)));
        const midTilt = (targetFrame.rotationDeg - fromFrame.rotationDeg) * 0.35;

        setIsTransitioningLeg(true);
        setActiveSubIndex(null);
        setHighlightedBullet(-1);

        // Stage 1: pull out wide to reveal the flight path across the world
        setCamera({
          x: midX,
          y: midY,
          zoom: pullZoom,
          rotate: midTilt,
          durationMs: 390,
          easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        });

        // Stage 2: swoop and dive into the destination frame
        flightTimerRef.current = window.setTimeout(() => {
          setActiveIndex(nextIdx);
          setActiveSubIndex(subIdx);
          setIsTransitioningLeg(false);
          setCamera(
            subIdx !== null
              ? computeSubtopicCam(targetFrame, subIdx)
              : computeFrameCam(targetFrame)
          );
          flightTimerRef.current = null;
        }, 400);
        return;
      }

      // From overview directly diving into a topic
      setActiveIndex(nextIdx);
      setActiveSubIndex(subIdx);
      setIsTransitioningLeg(false);
      setCamera(
        subIdx !== null
          ? computeSubtopicCam(targetFrame, subIdx)
          : computeFrameCam(targetFrame)
      );
    },
    [
      activeIndex,
      activeSubIndex,
      computeFrameCam,
      computeOverviewCam,
      computeSubtopicCam,
      spaciousFrames,
    ]
  );

  // Sync incoming deck prop
  useEffect(() => {
    setDeck(initialDeck);
    if (initialDeck?.theme) {
      setSelectedTheme(initialDeck.theme);
    }
    setActiveIndex(-1);
    setActiveSubIndex(null);
  }, [initialDeck]);

  // Reframe cleanly on viewport resize
  useEffect(() => {
    if (!isOpen || !deck) return;
    if (activeIndex < 0) {
      setCamera(computeOverviewCam());
    } else if (activeFrame && activeSubIndex !== null) {
      setCamera(computeSubtopicCam(activeFrame, activeSubIndex));
    } else if (activeFrame) {
      setCamera(computeFrameCam(activeFrame));
    }
  }, [
    isOpen,
    deck,
    stageSize.width,
    stageSize.height,
    activeIndex,
    activeSubIndex,
    activeFrame,
    computeOverviewCam,
    computeFrameCam,
    computeSubtopicCam,
  ]);

  useEffect(() => {
    autoPilotRef.current = autoPilot;
  }, [autoPilot]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const handleCloseStudio = useCallback(() => {
    if (deck) {
      onDeckChange?.(deck);
    }
    stopNarration();
    if (flightTimerRef.current !== null) {
      window.clearTimeout(flightTimerRef.current);
      flightTimerRef.current = null;
    }
    if (bulletNavTimerRef.current !== null) {
      window.clearTimeout(bulletNavTimerRef.current);
      bulletNavTimerRef.current = null;
    }
    genAbortRef.current?.abort();
    genAbortRef.current = null;
    detailAbortRef.current?.abort();
    detailAbortRef.current = null;
    rehearseAbortRef.current?.abort();
    rehearseAbortRef.current = null;
    try {
      recRef.current?.stop();
    } catch {
      // ignore stop error
    }
    setIsRehearsing(false);
    onClose();
  }, [deck, onClose, onDeckChange, stopNarration]);

  // Observe stage dimensions and clean up on close
  useEffect(() => {
    if (!isOpen) {
      stopNarration();
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
      if (bulletNavTimerRef.current !== null) {
        window.clearTimeout(bulletNavTimerRef.current);
        bulletNavTimerRef.current = null;
      }
      genAbortRef.current?.abort();
      genAbortRef.current = null;
      detailAbortRef.current?.abort();
      detailAbortRef.current = null;
      rehearseAbortRef.current?.abort();
      rehearseAbortRef.current = null;
      try {
        recRef.current?.stop();
      } catch {
        // ignore stop error
      }
      setIsRehearsing(false);
      return;
    }

    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, [isOpen, deck, stopNarration]);

  useEffect(() => {
    return () => {
      clearNarrationTimers();
      stopGeminiSpeech();
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
      }
      if (bulletNavTimerRef.current !== null) {
        window.clearTimeout(bulletNavTimerRef.current);
      }
      genAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      rehearseAbortRef.current?.abort();
      try {
        recRef.current?.stop();
      } catch {
        // ignore stop error
      }
    };
  }, [clearNarrationTimers]);

  // Rehearsal timer
  useEffect(() => {
    if (!isRehearsing) return;
    const id = window.setInterval(() => {
      setRehearsalElapsed(Math.max(0, Math.round((Date.now() - rehearsalStartedAt) / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRehearsing, rehearsalStartedAt]);

  const goNext = useCallback(() => {
    if (spaciousFrames.length === 0) return;
    setSlideKey((k) => k + 1);
    if (activeSubIndex !== null && activeFrame?.subtopics) {
      if (activeSubIndex < activeFrame.subtopics.length - 1) {
        flyToFrame(activeIndex, activeSubIndex + 1);
      } else {
        flyToFrame(activeIndex < spaciousFrames.length - 1 ? activeIndex + 1 : -1, null);
      }
      return;
    }
    flyToFrame(activeIndex < spaciousFrames.length - 1 ? activeIndex + 1 : -1, null);
  }, [activeFrame, activeIndex, activeSubIndex, flyToFrame, spaciousFrames.length]);

  const goPrev = useCallback(() => {
    if (spaciousFrames.length === 0) return;
    setSlideKey((k) => k + 1);
    if (activeSubIndex !== null) {
      if (activeSubIndex > 0) {
        flyToFrame(activeIndex, activeSubIndex - 1);
      } else {
        flyToFrame(activeIndex, null);
      }
      return;
    }
    const nextIdx =
      activeIndex > 0
        ? activeIndex - 1
        : activeIndex === 0
          ? -1
          : spaciousFrames.length - 1;
    flyToFrame(nextIdx, null);
  }, [activeIndex, activeSubIndex, flyToFrame, spaciousFrames.length]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ') {
        if (deck) {
          e.preventDefault();
          goNext();
        }
      } else if (e.key === 'ArrowLeft') {
        if (deck) {
          e.preventDefault();
          goPrev();
        }
      } else if (e.key === 'Escape') {
        if (activeSubIndex !== null) {
          flyToFrame(activeIndex, null);
        } else if (activeIndex >= 0) {
          flyToFrame(-1, null);
        } else {
          handleCloseStudio();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, deck, activeIndex, activeSubIndex, flyToFrame, goNext, goPrev, handleCloseStudio]);

  const getFrameNarrationScript = useCallback((frame: PreziFrame): string => {
    const base =
      frame.speakerNotes?.trim() || `${frame.title}. ${frame.bullets.join('. ')}`;
    return base;
  }, []);

  // Gemini Native Voice Auto-Pilot Narrator engine
  const narrateFrame = useCallback(
    (idx: number, voice: GeminiVoiceName) => {
      clearNarrationTimers();

      if (idx < 0 || idx >= spaciousFrames.length) {
        stopNarration();
        flyToFrame(-1, null);
        return;
      }

      const frame = spaciousFrames[idx];
      const script = getFrameNarrationScript(frame);
      const totalBullets = frame.bullets.length;

      // Prefetch next slide immediately for zero-gap transitions
      const nextFrame = spaciousFrames[idx + 1];
      if (nextFrame) {
        void prefetchGeminiSpeech(
          getFrameNarrationScript(nextFrame),
          voice,
          'Engaging, warm keynote storyteller voice with natural cinematic pacing and subtle emphasis.'
        );
      }

      setHighlightedBullet(-1);

      void playGeminiSpeech({
        text: script,
        voice,
        style:
          'Engaging, warm keynote storyteller voice with natural cinematic pacing, poised pauses, and genuine human warmth.',
        onLoading: () => {
          if (autoPilotRef.current) setNarratorState('loading');
        },
        onStart: () => {
          if (!autoPilotRef.current) return;
          setNarratorState('speaking');
          if (totalBullets > 0) {
            const approxDurationMs = Math.max(4500, script.split(/\s+/).length * 390);
            const perBulletMs = approxDurationMs / (totalBullets + 0.5);
            let currentBullet = 0;
            setHighlightedBullet(0);
            bulletTimerRef.current = window.setInterval(() => {
              currentBullet += 1;
              if (currentBullet < totalBullets) {
                setHighlightedBullet(currentBullet);
              } else if (bulletTimerRef.current !== null) {
                window.clearInterval(bulletTimerRef.current);
                bulletTimerRef.current = null;
              }
            }, perBulletMs);
          }
        },
        onEnd: () => {
          clearNarrationTimers();
          setHighlightedBullet(-1);
          if (!autoPilotRef.current) return;
          const nextIdx = idx + 1;
          if (nextIdx < spaciousFrames.length) {
            setNarratorState('loading');
            flyToFrame(nextIdx, null);
            advanceTimerRef.current = window.setTimeout(() => {
              if (autoPilotRef.current) {
                narrateFrame(nextIdx, voice);
              }
            }, 1050);
          } else {
            stopNarration();
            flyToFrame(-1, null);
          }
        },
        onError: (msg) => {
          stopNarration();
          onNotify?.(msg || 'Gemini voice could not play right now.');
        },
      });
    },
    [clearNarrationTimers, flyToFrame, getFrameNarrationScript, onNotify, spaciousFrames, stopNarration]
  );

  const persistDeck = useCallback(
    (nextDeck: PreziDeck, toast?: string) => {
      const now = Date.now();
      onDeckChange?.(nextDeck);
      onSaveHistory({
        id: nextDeck.id,
        kind: 'slides',
        title: nextDeck.title || 'Untitled presentation',
        summary: nextDeck.subtitle || nextDeck.overviewNote || `${nextDeck.frames.length} topics`,
        workspaceId,
        payload: nextDeck,
        createdAt: nextDeck.createdAt || now,
        updatedAt: now,
      });
      if (toast) onNotify?.(toast);
    },
    [onDeckChange, onNotify, onSaveHistory, workspaceId]
  );

  const openLineDetail = useCallback(
    async (frameIdx: number, lineIdx: number, forceRefresh = false) => {
      if (!deck) return;
      const baseFrames = ensureSpaciousFrames(deck.frames);
      const frame = baseFrames[frameIdx];
      if (!frame || !frame.bullets[lineIdx]) return;

      stopNarration();
      setDetailSpeechState('idle');
      setDetailLineIndex(lineIdx);
      setDetailError(null);

      const cacheKey = String(lineIdx);
      const cached = frame.lineDetails?.[cacheKey];
      if (cached && !forceRefresh) {
        setDetailLoading(false);
        return;
      }

      const seq = ++detailReqSeqRef.current;
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      setDetailLoading(true);
      try {
        const res = await fetch('/api/studio/slide-detail', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            deckTitle: deck.title,
            slideTitle: frame.title,
            slideKicker: frame.kicker,
            lineText: frame.bullets[lineIdx],
            siblingLines: frame.bullets,
            workspaceName,
            userApiKeys: getSavedUserApiKeys(),
          }),
        });
        const json = await res.json();
        if (seq !== detailReqSeqRef.current) return;
        if (!res.ok || !json?.detail) {
          throw new Error(json?.error || 'Could not generate visual deep dive.');
        }
        const detail = json.detail as SlideDetailView;
        setDeck((prev) => {
          if (!prev) return prev;
          const nextFrames = ensureSpaciousFrames(prev.frames).map((f, idx) =>
            idx === frameIdx
              ? {
                  ...f,
                  lineDetails: {
                    ...(f.lineDetails || {}),
                    [cacheKey]: detail,
                  },
                }
              : f
          );
          const updated: PreziDeck = { ...prev, frames: nextFrames };
          persistDeck(updated);
          return updated;
        });
      } catch (err) {
        if (seq !== detailReqSeqRef.current || (err as { name?: string })?.name === 'AbortError') return;
        setDetailError(
          err instanceof Error ? err.message : 'Unable to load visual deep dive right now.'
        );
      } finally {
        detailAbortRef.current = null;
        if (seq === detailReqSeqRef.current) {
          setDetailLoading(false);
        }
      }
    },
    [deck, persistDeck, stopNarration, workspaceName]
  );

  const closeLineDetail = useCallback(() => {
    detailReqSeqRef.current += 1;
    setDetailLineIndex(null);
    setDetailLoading(false);
    setDetailError(null);
    setDetailSpeechState('idle');
    stopGeminiSpeech();
  }, []);

  const handleListenDetail = useCallback(
    (text: string) => {
      if (detailSpeechState === 'speaking' || detailSpeechState === 'loading') {
        stopGeminiSpeech();
        setDetailSpeechState('idle');
        return;
      }
      unlockGeminiAudio();
      void playGeminiSpeech({
        text,
        voice: selectedVoice,
        style:
          'Engaging, warm keynote storyteller voice with calm poise, clear emphasis, and natural pacing.',
        onLoading: () => setDetailSpeechState('loading'),
        onStart: () => setDetailSpeechState('speaking'),
        onEnd: () => setDetailSpeechState('idle'),
        onError: (msg) => {
          setDetailSpeechState('idle');
          onNotify?.(msg || 'Could not play voice right now.');
        },
      });
    },
    [detailSpeechState, onNotify, selectedVoice]
  );

  const handleOpenHistoryItem = useCallback(
    (item: StudioHistoryItem) => {
      const histDeck = item.payload as PreziDeck | undefined;
      if (!histDeck || !Array.isArray(histDeck.frames)) return;
      stopNarration();
      setDeck(histDeck);
      setSelectedTheme(histDeck.theme || 'obsidian-cinema');
      setActiveIndex(-1);
      setActiveSubIndex(null);
      setEditOpen(false);
      onDeckChange?.(histDeck);
      if (window.innerWidth < 1024) setHistoryOpen(false);
    },
    [onDeckChange, stopNarration]
  );

  const handleDownloadHistoryItem = useCallback(
    async (item: StudioHistoryItem) => {
      const histDeck = item.payload as PreziDeck | undefined;
      if (!histDeck || !Array.isArray(histDeck.frames)) return;
      try {
        await exportPreziToPptx(histDeck);
        onNotify?.(`Downloaded "${histDeck.title}" (.pptx)`);
      } catch {
        onNotify?.('Could not export that presentation right now.');
      }
    },
    [onNotify]
  );

  const updateDeckMeta = (patch: Partial<Pick<PreziDeck, 'title' | 'subtitle' | 'overviewNote'>>) => {
    setDeck((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateFrameAt = (idx: number, patch: Partial<PreziFrame>) => {
    setDeck((prev) => {
      if (!prev) return prev;
      const baseFrames = ensureSpaciousFrames(prev.frames);
      const nextFrames = baseFrames.map((f, i) => (i === idx ? { ...f, ...patch } : f));
      return { ...prev, frames: nextFrames };
    });
  };

  const toggleAutoPilot = () => {
    if (!deck || spaciousFrames.length === 0) return;
    if (autoPilot) {
      stopNarration();
      return;
    }
    unlockGeminiAudio();
    const startIdx = activeIndex >= 0 ? activeIndex : 0;
    setAutoPilot(true);
    autoPilotRef.current = true;
    flyToFrame(startIdx, null);
    advanceTimerRef.current = window.setTimeout(() => {
      if (autoPilotRef.current) {
        narrateFrame(startIdx, selectedVoice);
      }
    }, activeIndex === startIdx ? 150 : 750);
  };

  const handleVoiceChange = (next: GeminiVoiceName) => {
    setSelectedVoice(next);
    saveGeminiVoice(next);
    if (autoPilot && activeIndex >= 0) {
      unlockGeminiAudio();
      narrateFrame(activeIndex, next);
    }
  };

  const handleThemeSwitch = (themeId: PreziThemeId) => {
    setSelectedTheme(themeId);
    setThemeMenuOpen(false);
    if (deck) {
      const updated: PreziDeck = { ...deck, theme: themeId };
      setDeck(updated);
      persistDeck(updated);
    }
  };

  const handleGenerateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!promptInput.trim() && snapImages.length === 0) || isGenerating) return;
    setGenError(null);
    setIsGenerating(true);
    genAbortRef.current?.abort();
    const controller = new AbortController();
    genAbortRef.current = controller;

    try {
      const res = await fetch('/api/studio/generate-slides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: promptInput.trim(),
          images: snapImages.map((img) => ({
            mimeType: img.mimeType,
            data: img.data,
            label: img.label,
          })),
          slideCount,
          atmosphereLevel,
          theme: selectedTheme,
          workspaceName,
          primaryColor: brandKit.primaryColor,
          accentColor: brandKit.accentColor,
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.deck) {
        throw new Error(json?.error || 'Could not generate slides.');
      }
      const nextDeck: PreziDeck = {
        id: `deck_${Date.now()}`,
        title: json.deck.title,
        subtitle: json.deck.subtitle || '',
        overviewNote: json.deck.overviewNote || '',
        theme: selectedTheme,
        atmosphereLevel,
        brand: brandKit,
        frames: json.deck.frames,
        createdAt: Date.now(),
      };
      const autoScene = matchSceneToTopic(`${nextDeck.title} ${json.deck.subtitle || ''}`);
      nextDeck.sceneId = autoScene;
      nextDeck.sceneAutoMatch = true;
      nextDeck.sceneBlur = 0;
      nextDeck.sceneDim = 32;
      nextDeck.scenePaused = false;
      setDeck(nextDeck);
      setActiveIndex(-1);
      setActiveSubIndex(null);
      setEditOpen(false);
      persistDeck(nextDeck, 'Saved presentation to Live Canvas history');
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setGenError(err instanceof Error ? err.message : 'Unable to generate presentation.');
      }
    } finally {
      genAbortRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleExportPptx = async () => {
    if (!deck || isExporting) return;
    setIsExporting(true);
    setExportOpen(false);
    try {
      await exportPreziToPptx(deck);
      onNotify?.('Downloaded PowerPoint (.pptx) presentation');
    } finally {
      setIsExporting(false);
    }
  };

  const handleStartRehearsal = () => {
    const Ctor = getSpeechRecCtor();
    if (!Ctor) return;
    if (isRehearsing) {
      recRef.current?.stop();
      setIsRehearsing(false);
      return;
    }
    if (activeIndex < 0 && spaciousFrames.length > 0) {
      flyToFrame(0, null);
    }
    setRehearsalFeedback(null);
    setRehearsalTranscript('');
    const now = Date.now();
    setRehearsalStartedAt(now);
    setRehearsalElapsed(0);

    try {
      const rec = new Ctor();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (ev) => {
        let out = '';
        for (let i = 0; i < ev.results.length; i++) {
          out += `${ev.results[i][0].transcript} `;
        }
        setRehearsalTranscript(out.trim());
      };
      rec.onerror = () => setIsRehearsing(false);
      rec.onend = () => setIsRehearsing(false);
      recRef.current = rec;
      setIsRehearsing(true);
      rec.start();
    } catch {
      setIsRehearsing(false);
    }
  };

  const handleReviewRehearsal = async () => {
    if (!activeFrame || !rehearsalTranscript.trim() || isScoringRehearsal) return;
    if (isRehearsing) {
      recRef.current?.stop();
      setIsRehearsing(false);
    }
    setIsScoringRehearsal(true);
    rehearseAbortRef.current?.abort();
    const controller = new AbortController();
    rehearseAbortRef.current = controller;
    try {
      const res = await fetch('/api/studio/rehearse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          slideTitle: activeFrame.title,
          slideBullets: activeFrame.bullets,
          speakerNotes: activeFrame.speakerNotes,
          spokenTranscript: rehearsalTranscript.trim(),
          durationSec: Math.max(3, rehearsalElapsed),
          userApiKeys: getSavedUserApiKeys(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRehearsalFeedback(data as RehearsalFeedback);
      }
    } catch {
      // ignore abort error
    } finally {
      rehearseAbortRef.current = null;
      setIsScoringRehearsal(false);
    }
  };

  const worldTransform = `scale(${camera.zoom}) rotate(${camera.rotate}deg) translate3d(${-camera.x}px, ${-camera.y}px, 0px)`;
  const parallaxBgX = -camera.x * 0.14;
  const parallaxBgY = -camera.y * 0.14;
  const parallaxOrbX = -camera.x * 0.22;
  const parallaxOrbY = -camera.y * 0.22;

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col onenu-backdrop-enter ${themePalette.isLight ? 'bg-slate-100 text-slate-950' : 'bg-[#070B14] text-slate-100'}`}
      role="dialog"
      aria-modal="true"
      aria-label="Live Canvas Studio"
    >
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files || []).filter((f) =>
            f.type.startsWith('image/')
          );
          if (files.length) {
            const imgs = await Promise.all(
              files.slice(0, 3).map((f) => fileToChatImage(f, 'upload'))
            );
            setSnapImages((prev) => [...prev, ...imgs].slice(-3));
          }
          e.target.value = '';
        }}
      />

      {/* Top Bar */}
      <header
        className={`h-14 px-3 sm:px-5 border-b ${themePalette.headerBorder} ${themePalette.headerBg} backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-20`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleCloseStudio}
            aria-label="Back"
            className={`min-h-[34px] -ml-1 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
              themePalette.isLight
                ? 'text-slate-800 hover:bg-slate-200/70'
                : 'text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <Presentation
            className="w-4 h-4 shrink-0"
            style={{ color: themePalette.pathActive }}
          />
          <h2 className={`font-display text-sm sm:text-[15px] font-semibold truncate ${themePalette.textPrimary}`}>
            {deck ? deck.title : 'Live Canvas'}
          </h2>
          {deck && (
            <span className={`hidden md:inline text-xs tabular-nums whitespace-nowrap ${themePalette.textMuted}`}>
              {activeSubtopic
                ? `Topic ${activeIndex + 1} · ${activeSubtopic.label}`
                : activeIndex < 0
                  ? `Overview · ${spaciousFrames.length} topics`
                  : `Topic ${activeIndex + 1} of ${spaciousFrames.length}`}
            </span>
          )}
        </div>

        {deck && (
          <nav
            aria-label="Live Canvas Sections"
            className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-black/20 dark:bg-black/35 border border-white/10 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setActiveTab('slides')}
              className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeTab === 'slides'
                  ? 'bg-[#0F52BA] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Presentation className="w-3.5 h-3.5" />
              <span>Slides</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('polished')}
              className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeTab === 'polished'
                  ? 'bg-[#0F52BA] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Polished Document</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeTab === 'report'
                  ? 'bg-[#0F52BA] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Report Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('transcript')}
              className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeTab === 'transcript'
                  ? 'bg-[#0F52BA] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Original Transcript</span>
            </button>
          </nav>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              historyOpen
                ? 'bg-[#0F52BA] text-white'
                : themePalette.isLight
                  ? 'text-slate-700 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-slate-800/80'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">History</span>
            {historyItems.length > 0 && (
              <span className="text-[11px] tabular-nums opacity-80">({historyItems.length})</span>
            )}
          </button>

          {deck && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditOpen((prev) => {
                    const next = !prev;
                    if (next) setRehearseOpen(false);
                    return next;
                  });
                }}
                className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  editOpen
                    ? 'bg-sky-600 text-white'
                    : themePalette.isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Edit</span>
              </button>

              <button
                type="button"
                onClick={() => flyToFrame(-1, null)}
                className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeIndex < 0
                    ? themePalette.isLight
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-800 text-white'
                    : themePalette.isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Overview</span>
              </button>

              {/* Living Scenes Picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setSceneMenuOpen((p) => !p);
                    setThemeMenuOpen(false);
                    setExportOpen(false);
                  }}
                  title="Choose living animated scene"
                  className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    sceneMenuOpen
                      ? 'bg-[#0F52BA] text-white'
                      : themePalette.isLight
                        ? 'text-slate-700 hover:bg-slate-100'
                        : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <SunMedium className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Scene</span>
                </button>
                {sceneMenuOpen && (
                  <div className="absolute right-0 mt-1.5 z-50">
                    <ScenePickerPopover
                      sceneId={((deck.sceneId as LiveSceneId) || matchSceneToTopic(`${deck.title} ${deck.subtitle}`))}
                      blur={deck.sceneBlur ?? 0}
                      dim={deck.sceneDim ?? 32}
                      paused={Boolean(deck.scenePaused)}
                      autoMatch={Boolean(deck.sceneAutoMatch)}
                      onSelectScene={(id) => {
                        const updated: PreziDeck = { ...deck, sceneId: id, sceneAutoMatch: false };
                        setDeck(updated);
                        persistDeck(updated);
                      }}
                      onBlurChange={(val) => {
                        const updated: PreziDeck = { ...deck, sceneBlur: val };
                        setDeck(updated);
                        persistDeck(updated);
                      }}
                      onDimChange={(val) => {
                        const updated: PreziDeck = { ...deck, sceneDim: val };
                        setDeck(updated);
                        persistDeck(updated);
                      }}
                      onTogglePause={() => {
                        const updated: PreziDeck = { ...deck, scenePaused: !deck.scenePaused };
                        setDeck(updated);
                        persistDeck(updated);
                      }}
                      onAutoMatch={() => {
                        const matched = matchSceneToTopic(`${deck.title} ${deck.subtitle} ${deck.overviewNote}`);
                        const updated: PreziDeck = { ...deck, sceneId: matched, sceneAutoMatch: true };
                        setDeck(updated);
                        persistDeck(updated, 'Scene auto-matched to topic');
                      }}
                      onClose={() => setSceneMenuOpen(false)}
                    />
                  </div>
                )}
              </div>

              {/* Theme Switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setThemeMenuOpen((p) => !p);
                    setSceneMenuOpen(false);
                  }}
                  title="Switch cinematic theme"
                  className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    themePalette.isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Theme</span>
                </button>
                {themeMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-700/80 bg-[#0F172A] text-slate-100 shadow-2xl p-1.5 z-40">
                    {THEME_LIST.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleThemeSwitch(t.id)}
                        className={`w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 transition-colors ${
                          (deck.theme || selectedTheme) === t.id
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-300 hover:bg-slate-800/60'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                          style={{ background: t.swatch }}
                        />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Gemini Voice Picker */}
              <select
                value={selectedVoice}
                onChange={(e) => handleVoiceChange(e.target.value as GeminiVoiceName)}
                aria-label="Narrator voice"
                title="Gemini natural voice"
                className={`hidden sm:block h-[34px] rounded-lg px-2 text-xs font-medium border focus:outline-none ${
                  themePalette.isLight
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-900/90 border-slate-700 text-slate-200'
                }`}
              >
                {GEMINI_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    Voice: {v.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={toggleAutoPilot}
                title="Narrate presentation with Gemini natural voice"
                className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  autoPilot
                    ? 'bg-[#0F52BA] text-white'
                    : themePalette.isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                {autoPilot ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {narratorState === 'loading' ? 'Preparing voice…' : 'Pause narrator'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Narrate</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setRehearseOpen((prev) => {
                    const next = !prev;
                    if (next) setEditOpen(false);
                    return next;
                  })
                }
                className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  rehearseOpen
                    ? 'bg-emerald-600 text-white'
                    : themePalette.isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Rehearse</span>
              </button>

              {onShareDeck && (
                <button
                  type="button"
                  onClick={() => onShareDeck(deck)}
                  title="Create shareable read-only link"
                  className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    themePalette.isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Share</span>
                </button>
              )}

              {/* Download Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportOpen((p) => !p)}
                  disabled={isExporting}
                  className="min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isExporting ? 'Exporting…' : 'Download'}</span>
                </button>

                {exportOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-slate-700 bg-[#131B2E] text-slate-100 shadow-2xl py-1.5 z-40">
                    <button
                      type="button"
                      onClick={handleExportPptx}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-800 flex items-center gap-2.5"
                    >
                      <FileDown className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div>PowerPoint (.pptx)</div>
                        <div className="text-[11px] text-slate-400 font-normal">
                          Editable 16:9 slides + notes
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        exportPreziToInteractiveHtml(deck);
                        onNotify?.('Downloaded Interactive Live Canvas (.html)');
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-800 flex items-center gap-2.5"
                    >
                      <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                      <div>
                        <div>Interactive Zoom Show (.html)</div>
                        <div className="text-[11px] text-slate-400 font-normal">
                          Offline pan &amp; zoom Live Canvas
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        exportPreziToPdf(deck);
                        onNotify?.('Downloaded PDF Handout');
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-800 flex items-center gap-2.5"
                    >
                      <Download className="w-4 h-4 text-rose-400 shrink-0" />
                      <div>
                        <div>PDF Handout (.pdf)</div>
                        <div className="text-[11px] text-slate-400 font-normal">
                          Print-ready slide pages
                        </div>
                      </div>
                    </button>
                    {onSendToDocStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          setExportOpen(false);
                          const text = spaciousFrames
                            .map((f, i) => `## ${i + 1}. ${f.title}\n${f.bullets.map((b) => `- ${b}`).join('\n')}${f.speakerNotes ? `\n\nNotes: ${f.speakerNotes}` : ''}`)
                            .join('\n\n');
                          onSendToDocStudio(deck.title, text);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-800 flex items-center gap-2.5 border-t border-slate-800/80"
                      >
                        <ArrowUpRight className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div>
                          <div>Send to Doc Studio</div>
                          <div className="text-[11px] text-slate-400 font-normal">
                            Turn deck into Word/PDF handout
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  stopNarration();
                  setDeck(null);
                  setActiveIndex(-1);
                  setActiveSubIndex(null);
                }}
                title="Create new deck"
                className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg transition-colors ${
                  themePalette.isLight
                    ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCloseStudio}
            aria-label="Close slide studio"
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
              themePalette.isLight
                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {deck && (
        <nav
          aria-label="Live Canvas Mobile Sections"
          className="lg:hidden flex items-center justify-around px-2 py-1.5 border-b border-white/10 bg-black/30 backdrop-blur-md overflow-x-auto gap-1 z-20 shrink-0"
        >
          <button
            type="button"
            onClick={() => setActiveTab('slides')}
            className={`min-h-[28px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-all ${
              activeTab === 'slides' ? 'bg-[#0F52BA] text-white shadow-sm' : 'text-slate-300'
            }`}
          >
            <Presentation className="w-3 h-3" />
            <span>Slides</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('polished')}
            className={`min-h-[28px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-all ${
              activeTab === 'polished' ? 'bg-[#0F52BA] text-white shadow-sm' : 'text-slate-300'
            }`}
          >
            <FileText className="w-3 h-3" />
            <span>Document</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`min-h-[28px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-all ${
              activeTab === 'report' ? 'bg-[#0F52BA] text-white shadow-sm' : 'text-slate-300'
            }`}
          >
            <FileSpreadsheet className="w-3 h-3" />
            <span>Report</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('transcript')}
            className={`min-h-[28px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-all ${
              activeTab === 'transcript' ? 'bg-[#0F52BA] text-white shadow-sm' : 'text-slate-300'
            }`}
          >
            <Mic className="w-3 h-3" />
            <span>Transcript</span>
          </button>
        </nav>
      )}

      {/* Main Content */}
      {!deck ? (
        <div
          className="flex-1 flex min-h-0 overflow-hidden"
          style={{ background: themePalette.stageBg }}
        >
          {historyOpen && (
            <StudioHistoryPanel
              title="Slides History"
              items={historyItems}
              activeId={null}
              darkSurface
              onClose={() => setHistoryOpen(false)}
              onOpenItem={handleOpenHistoryItem}
              onDownloadItem={handleDownloadHistoryItem}
              onDeleteItem={onDeleteHistory}
            />
          )}
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4 sm:p-8">
          <form
            onSubmit={handleGenerateDeck}
            className={`w-full max-w-xl rounded-2xl border p-6 space-y-5 shadow-2xl ${
              themePalette.isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0F172A]/95 border-slate-800 text-white'
            }`}
          >
            <div className="space-y-1.5">
              <div
                className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider"
                style={{ color: themePalette.pathActive }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Live Canvas · Cinematic Zoom Studio</span>
              </div>
              <h3 className="font-display text-2xl font-semibold">
                Build a sweeping, narrated zoom presentation
              </h3>
              <p className={`text-sm ${themePalette.textMuted}`}>
                Topics spread across a wide open spatial canvas with dramatic zoom flights, nested deep-dive bubbles, kinetic text reveals, and natural voice narration.
              </p>
            </div>

            {genError && (
              <div className="rounded-xl border border-red-800/70 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200">
                {genError}
              </div>
            )}

            <textarea
              rows={3}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="e.g. The story of how electricity changed human life, or Q4 product vision for our team..."
              className={`w-full rounded-xl border p-3.5 text-sm focus:outline-none focus:border-[#60A5FA] ${
                themePalette.isLight
                  ? 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400'
                  : 'border-slate-700 bg-[#090E1A] text-white placeholder:text-slate-500'
              }`}
            />

            {/* Theme Picker */}
            <div className="space-y-2">
              <label className={`block text-xs font-medium ${themePalette.textMuted}`}>
                Visual atmosphere
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {THEME_LIST.map((t) => {
                  const active = selectedTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTheme(t.id)}
                      className={`p-2 rounded-xl border text-left transition-all ${
                        active
                          ? 'border-[#60A5FA] ring-2 ring-[#60A5FA]/30'
                          : themePalette.isLight
                            ? 'border-slate-200 hover:border-slate-300'
                            : 'border-slate-700/80 hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="block h-5 w-full rounded-md mb-1.5"
                        style={{ background: t.swatch }}
                      />
                      <span className="text-[11px] font-medium block truncate">
                        {t.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {snapImages.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {snapImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative rounded-xl overflow-hidden border border-slate-700"
                  >
                    <img
                      src={img.previewUrl}
                      alt={img.label}
                      className="h-16 w-24 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSnapImages((prev) => prev.filter((x) => x.id !== img.id))
                      }
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => uploadRef.current?.click()}
                  className={`min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium ${
                    themePalette.isLight
                      ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-200'
                  }`}
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Add image</span>
                </button>

                <select
                  value={slideCount}
                  onChange={(e) => setSlideCount(Number(e.target.value))}
                  aria-label="Number of topic frames"
                  className={`h-[38px] rounded-xl border px-2.5 text-xs font-medium ${
                    themePalette.isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-800'
                      : 'border-slate-700 bg-slate-800/70 text-slate-200'
                  }`}
                >
                  <option value={5}>5 topics</option>
                  <option value={6}>6 topics</option>
                  <option value={8}>8 topics</option>
                  <option value={10}>10 topics (Max)</option>
                </select>

                <select
                  value={atmosphereLevel}
                  onChange={(e) => setAtmosphereLevel(Number(e.target.value))}
                  aria-label="Visual atmosphere intensity level"
                  className={`h-[38px] rounded-xl border px-2.5 text-xs font-medium ${
                    themePalette.isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-800'
                      : 'border-slate-700 bg-slate-800/70 text-slate-200'
                  }`}
                >
                  <option value={6}>Atmosphere: 6</option>
                  <option value={8}>Atmosphere: 8</option>
                  <option value={10}>Atmosphere: 10 (Max)</option>
                </select>

                <select
                  value={selectedVoice}
                  onChange={(e) => handleVoiceChange(e.target.value as GeminiVoiceName)}
                  aria-label="Narrator voice"
                  className={`h-[38px] rounded-xl border px-2.5 text-xs font-medium ${
                    themePalette.isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-800'
                      : 'border-slate-700 bg-slate-800/70 text-slate-200'
                  }`}
                >
                  {GEMINI_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} · {v.vibe}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={isGenerating || (!promptInput.trim() && snapImages.length === 0)}
                className="min-h-[42px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-sm font-medium disabled:opacity-50 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isGenerating ? 'Designing world…' : 'Create Live Canvas'}</span>
              </button>
            </div>
          </form>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 relative">
          {historyOpen && (
            <StudioHistoryPanel
              title="Slides History"
              items={historyItems}
              activeId={deck.id}
              darkSurface
              onClose={() => setHistoryOpen(false)}
              onOpenItem={handleOpenHistoryItem}
              onDownloadItem={handleDownloadHistoryItem}
              onDeleteItem={onDeleteHistory}
            />
          )}
          {/* Interactive Cinematic Spatial Canvas */}
          <div
            ref={stageRef}
            className="flex-1 relative overflow-hidden select-none"
            style={{ background: themePalette.stageBg }}
          >
            {/* Living Animated SVG/CSS Scene Background */}
            <LiveCanvasSceneLayer
              sceneId={((deck.sceneId as LiveSceneId) || matchSceneToTopic(`${deck.title} ${deck.subtitle}`))}
              blur={deck.sceneBlur ?? 0}
              dim={deck.sceneDim ?? 32}
              atmosphereLevel={deck.atmosphereLevel || 10}
              paused={Boolean(deck.scenePaused) || isTabHidden}
              isLightTheme={themePalette.isLight}
            />
            {/* Lightweight Static Ambient Tints (no continuous GPU blur/shadow loops) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-28 -left-24 w-[640px] h-[640px] rounded-full opacity-55 transition-transform duration-700 ease-out"
              style={{
                background: `radial-gradient(circle, ${themePalette.orbA}, transparent 68%)`,
                transform: `translate3d(${parallaxOrbX}px, ${parallaxOrbY}px, 0px)`,
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-32 -right-24 w-[660px] h-[660px] rounded-full opacity-45 transition-transform duration-700 ease-out"
              style={{
                background: `radial-gradient(circle, ${themePalette.orbB}, transparent 68%)`,
                transform: `translate3d(${-parallaxOrbX * 0.85}px, ${-parallaxOrbY * 0.85}px, 0px)`,
              }}
            />

            {/* Subtle Orbital Astrolabe Rings (static unless presenting with motion enabled) */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-1/2 top-1/2 w-[680px] h-[680px] rounded-full border ${
                autoPilot && !deck.scenePaused && !isTabHidden
                  ? 'animate-onenu-ring-spin'
                  : '-translate-x-1/2 -translate-y-1/2'
              }`}
              style={{
                borderColor: themePalette.isLight
                  ? 'rgba(15, 23, 42, 0.08)'
                  : 'rgba(255, 255, 255, 0.09)',
                borderStyle: 'dashed',
                borderWidth: '1px',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1040px] h-[1040px] rounded-full border"
              style={{
                borderColor: themePalette.isLight
                  ? 'rgba(15, 82, 186, 0.07)'
                  : 'rgba(255, 255, 255, 0.065)',
                borderWidth: '1px',
              }}
            />

            {/* Parallax Spatial Dot Field */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-24 opacity-70 transition-transform duration-700 ease-out"
              style={{
                backgroundImage: `radial-gradient(${themePalette.dotColor} 1.4px, transparent 1.4px)`,
                backgroundSize: '40px 40px',
                transform: `translate3d(${parallaxBgX % 80}px, ${parallaxBgY % 80}px, 0px)`,
              }}
            />

            {/* Soft Cinematic Edge Vignette to keep focus on slides */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: themePalette.isLight
                  ? 'radial-gradient(circle at 50% 48%, transparent 52%, rgba(15, 23, 42, 0.08) 100%)'
                  : 'radial-gradient(circle at 50% 48%, transparent 48%, rgba(2, 6, 15, 0.56) 100%)',
              }}
            />

            {/* Back-to-Topic Floating Pill when deeply zoomed into a subtopic */}
            {activeSubtopic && activeFrame && (
              <button
                type="button"
                onClick={() => flyToFrame(activeIndex, null)}
                className="absolute top-4 left-4 z-30 min-h-[36px] px-3.5 rounded-full bg-black/70 hover:bg-black/85 text-white text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-md border border-white/15 shadow-lg transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to {activeFrame.title}</span>
              </button>
            )}

            {/* World Plane driven by Two-Stage Camera */}
            <div
              className="absolute left-1/2 top-1/2 w-0 h-0 will-change-transform"
              style={{
                transform: worldTransform,
                transformOrigin: '0 0',
                transition: `transform ${camera.durationMs}ms ${camera.easing}`,
              }}
            >
              {/* Connecting Flight Paths SVG */}
              <svg
                width={worldBounds.width + 600}
                height={worldBounds.height + 600}
                viewBox={`${-(worldBounds.width + 600) / 2} ${-(worldBounds.height + 600) / 2} ${worldBounds.width + 600} ${worldBounds.height + 600}`}
                className="absolute pointer-events-none"
                style={{
                  left: -(worldBounds.width + 600) / 2,
                  top: -(worldBounds.height + 600) / 2,
                }}
              >
                {spaciousFrames.slice(0, -1).map((a, idx) => {
                  const b = spaciousFrames[idx + 1];
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2 - (idx % 2 === 0 ? 180 : -180);
                  const isActiveLeg =
                    activeIndex === idx || activeIndex === idx + 1 || isTransitioningLeg;
                  return (
                    <path
                      key={`${a.id}-${b.id}`}
                      d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                      fill="none"
                      stroke={
                        isActiveLeg
                          ? themePalette.pathActive
                          : themePalette.pathInactive
                      }
                      strokeWidth={isActiveLeg ? 6 : 3.5}
                      strokeDasharray={isActiveLeg ? '18 18' : '12 16'}
                      className={isActiveLeg ? 'animate-onenu-flight' : undefined}
                      opacity={activeIndex < 0 ? 0.9 : isActiveLeg ? 0.85 : 0.2}
                    />
                  );
                })}
              </svg>

              {/* Center Hub Anchor */}
              <div
                onClick={() => flyToFrame(-1, null)}
                style={{
                  background: themePalette.hubBg,
                  borderColor: themePalette.cardBorder,
                  opacity: activeIndex < 0 ? 1 : 0.16,
                  filter: activeIndex < 0 ? 'none' : 'blur(4px)',
                  transition: 'opacity 550ms ease, filter 550ms ease',
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-[420px] rounded-3xl border-2 px-8 py-7 text-center shadow-2xl cursor-pointer backdrop-blur-md"
              >
                <p
                  className="text-xs font-bold uppercase tracking-[0.22em] mb-2"
                  style={{ color: deck.brand.accentColor || themePalette.pathActive }}
                >
                  {workspaceName || 'Live Canvas'}
                </p>
                <p className={`font-display text-3xl font-bold leading-tight ${themePalette.textPrimary}`}>
                  {deck.title}
                </p>
                {deck.subtitle && (
                  <p className={`text-sm mt-2.5 leading-relaxed ${themePalette.textMuted}`}>
                    {deck.subtitle}
                  </p>
                )}
              </div>

              {/* Topic Cluster Frames & Nested Sub-topic Bubbles */}
              {spaciousFrames.map((frame, idx) => {
                const isActive = idx === activeIndex;
                const isOverview = activeIndex < 0;
                const frameColor =
                  frame.clusterColor || deck.brand.primaryColor || themePalette.pathActive;
                const cardWidth = frame.visual ? 580 : 500;
                const dimOut = !isOverview && !isActive && !isTransitioningLeg;
                const subtopics = frame.subtopics || [];

                return (
                  <div
                    key={frame.id}
                    style={{
                      position: 'absolute',
                      transform: `translate(${frame.x}px, ${frame.y}px) rotate(${frame.rotationDeg || 0}deg) scale(${frame.scale || 1})`,
                      zIndex: isActive ? 10 : 1,
                    }}
                  >
                    <article
                      onClick={() => flyToFrame(idx, null)}
                      style={{
                        width: cardWidth,
                        marginLeft: -cardWidth / 2,
                        marginTop: -210,
                        background: themePalette.cardBg,
                        borderColor: isActive ? frameColor : themePalette.cardBorder,
                        boxShadow: isActive
                          ? `0 40px 100px -18px ${frameColor}55`
                          : '0 24px 60px rgba(0,0,0,0.38)',
                        opacity: dimOut ? 0.16 : isActive && activeSubIndex !== null ? 0.36 : 1,
                        filter: dimOut
                          ? 'blur(5px)'
                          : isActive && activeSubIndex !== null
                            ? 'blur(3px)'
                            : 'none',
                        transition: 'opacity 520ms ease, filter 520ms ease, border-color 400ms ease, box-shadow 450ms ease',
                      }}
                      className="rounded-3xl border-2 p-8 cursor-pointer"
                    >
                      <div
                        key={`kicker-${frame.id}-${isActive ? 'a' : 'o'}`}
                        className={`flex items-center justify-between gap-2 mb-3 ${
                          isActive ? 'animate-onenu-rise' : ''
                        }`}
                      >
                        <span
                          className="text-xs font-bold uppercase tracking-[0.18em]"
                          style={{ color: frameColor }}
                        >
                          {String(idx + 1).padStart(2, '0')} · {frame.kicker}
                        </span>
                        {subtopics.length > 0 && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${themePalette.textMuted}`}
                          >
                            <Layers className="w-3 h-3" />
                            <span>{subtopics.length} deep dives</span>
                          </span>
                        )}
                      </div>

                      <h3
                        key={`title-${frame.id}-${isActive ? 'a' : 'o'}`}
                        className={`font-display text-[28px] font-bold leading-[1.16] mb-5 ${
                          themePalette.textPrimary
                        } ${isActive ? 'animate-onenu-drop' : ''}`}
                      >
                        {frame.title}
                      </h3>

                      <ul
                        key={`bullets-${frame.id}-${isActive ? 'a' : 'o'}`}
                        className="space-y-2.5"
                      >
                        {frame.bullets.map((b, bi) => {
                          const isHighlighted = isActive && highlightedBullet === bi;
                          const hasCachedDetail = Boolean(frame.lineDetails?.[String(bi)]);
                          return (
                            <li
                              key={bi}
                              style={{
                                animationDelay: isActive ? `${140 + bi * 110}ms` : undefined,
                                background: isHighlighted
                                  ? themePalette.bulletActiveBg
                                  : themePalette.bulletBg,
                                borderLeftColor: isHighlighted
                                  ? frameColor
                                  : hasCachedDetail
                                    ? `${frameColor}88`
                                    : 'transparent',
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isActive) {
                                  flyToFrame(idx, null);
                                  if (bulletNavTimerRef.current !== null) {
                                    window.clearTimeout(bulletNavTimerRef.current);
                                  }
                                  bulletNavTimerRef.current = window.setTimeout(() => {
                                    bulletNavTimerRef.current = null;
                                    void openLineDetail(idx, bi);
                                  }, 220);
                                  return;
                                }
                                void openLineDetail(idx, bi);
                              }}
                              title="Click to zoom in & explore details, examples, formulas & visuals"
                              className={`group rounded-xl border-l-4 px-3.5 py-2.5 text-[15px] leading-relaxed transition-all duration-300 flex items-center justify-between gap-2.5 ${
                                themePalette.bulletText
                              } ${isActive ? 'animate-onenu-rise cursor-pointer hover:brightness-110 hover:translate-x-0.5' : ''} ${
                                isHighlighted ? 'scale-[1.015] font-medium' : ''
                              }`}
                            >
                              <span className="min-w-0 flex-1">{b}</span>
                              {isActive && (
                                <span
                                  className={`inline-flex items-center gap-1 text-[10.5px] font-semibold shrink-0 transition-opacity ${
                                    hasCachedDetail
                                      ? 'opacity-90'
                                      : 'opacity-40 group-hover:opacity-100'
                                  }`}
                                  style={{ color: frameColor }}
                                >
                                  {hasCachedDetail && (
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: frameColor }}
                                    />
                                  )}
                                  <span className="hidden sm:inline">Explore</span>
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>

                      {frame.calloutMetric && (
                        <div
                          key={`metric-${frame.id}-${isActive ? 'a' : 'o'}`}
                          className={`mt-5 rounded-2xl px-4 py-3 border-l-4 ${
                            isActive ? 'animate-onenu-pop' : ''
                          }`}
                          style={{
                            borderLeftColor: frameColor,
                            background: themePalette.bulletBg,
                            animationDelay: isActive ? '340ms' : undefined,
                          }}
                        >
                          <div className={`font-display text-2xl font-bold tabular-nums ${themePalette.textPrimary}`}>
                            {frame.calloutMetric.value}
                          </div>
                          <div className={`text-xs ${themePalette.textMuted}`}>
                            {frame.calloutMetric.label}
                          </div>
                        </div>
                      )}

                      {frame.visual && (
                        <div className="mt-4" onClick={(e) => e.stopPropagation()}>
                          <VisualBlockRenderer
                            visual={frame.visual}
                            primaryColor={deck.brand.primaryColor}
                            accentColor={deck.brand.accentColor}
                            compact
                          />
                        </div>
                      )}
                    </article>

                    {/* Nested Level-3 Sub-topic Bubbles orbiting beside the frame */}
                    {subtopics.map((sub, si) => {
                      const { dx, dy } = getSubtopicOffset(si, subtopics.length, Boolean(frame.visual));
                      const isSubFocused = isActive && activeSubIndex === si;
                      const showBubble = isActive || isSubFocused;
                      if (!showBubble) return null;

                      return (
                        <div
                          key={sub.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            flyToFrame(idx, isSubFocused ? null : si);
                          }}
                          style={{
                            left: dx,
                            top: dy,
                            width: isSubFocused ? 310 : 210,
                            marginLeft: isSubFocused ? -155 : -105,
                            marginTop: isSubFocused ? -110 : -48,
                            background: themePalette.subBg,
                            borderColor: isSubFocused ? frameColor : themePalette.cardBorder,
                            boxShadow: isSubFocused
                              ? `0 30px 70px -10px ${frameColor}66`
                              : '0 14px 36px rgba(0,0,0,0.34)',
                            animationDelay: `${260 + si * 90}ms`,
                          }}
                          className={`absolute rounded-2xl border-2 cursor-pointer transition-all duration-500 animate-onenu-pop ${
                            isSubFocused ? 'p-5 z-20' : 'px-4 py-3 hover:scale-105'
                          }`}
                        >
                          <div
                            className="text-[10px] font-bold uppercase tracking-widest mb-1"
                            style={{ color: frameColor }}
                          >
                            {sub.label}
                          </div>
                          <div
                            className={`font-display font-bold leading-snug ${themePalette.textPrimary} ${
                              isSubFocused ? 'text-lg mb-2' : 'text-[13px] line-clamp-2'
                            }`}
                          >
                            {sub.headline}
                          </div>
                          {isSubFocused ? (
                            <>
                              <p className={`text-[12.5px] leading-relaxed ${themePalette.textMuted}`}>
                                {sub.detail}
                              </p>
                              {sub.metric && (
                                <div
                                  className="mt-3 pt-2.5 border-t"
                                  style={{ borderColor: themePalette.cardBorder }}
                                >
                                  <div className={`font-display text-lg font-bold tabular-nums ${themePalette.textPrimary}`}>
                                    {sub.metric.value}
                                  </div>
                                  <div className={`text-[11px] ${themePalette.textMuted}`}>
                                    {sub.metric.label}
                                  </div>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className={`text-[10.5px] mt-1 ${themePalette.textMuted}`}>
                              Click to zoom in
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Inline Slide & Deck Editor Side Drawer */}
          {editOpen && (
            <aside className="w-80 sm:w-96 border-l border-slate-800 bg-[#0D1322] text-slate-100 p-4 overflow-y-auto space-y-4 shrink-0 z-20 scroll-thin">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-white">
                  Edit presentation
                </h3>
                <button
                  type="button"
                  onClick={() => persistDeck(deck, 'Saved presentation changes')}
                  className="min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>

              <div className="space-y-2.5 pb-3 border-b border-slate-800">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-400">Deck title</span>
                  <input
                    type="text"
                    value={deck.title}
                    onChange={(e) => updateDeckMeta({ title: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#070B14] text-xs text-white focus:outline-none focus:border-[#60A5FA]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-400">Subtitle</span>
                  <input
                    type="text"
                    value={deck.subtitle || ''}
                    onChange={(e) => updateDeckMeta({ subtitle: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#070B14] text-xs text-white focus:outline-none focus:border-[#60A5FA]"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-medium text-slate-400 block">Jump to topic</span>
                <div className="flex flex-wrap gap-1.5">
                  {spaciousFrames.map((f, i) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => flyToFrame(i, null)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        activeIndex === i
                          ? 'bg-[#0F52BA] text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>

              {activeFrame ? (
                <div className="space-y-3 pt-1">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      Topic {activeIndex + 1} kicker
                    </span>
                    <input
                      type="text"
                      value={activeFrame.kicker}
                      onChange={(e) => updateFrameAt(activeIndex, { kicker: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#070B14] text-xs text-white focus:outline-none focus:border-[#60A5FA]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">Headline</span>
                    <input
                      type="text"
                      value={activeFrame.title}
                      onChange={(e) => updateFrameAt(activeIndex, { title: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#070B14] text-xs text-white focus:outline-none focus:border-[#60A5FA]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      Key points (one per line)
                    </span>
                    <textarea
                      rows={5}
                      value={activeFrame.bullets.join('\n')}
                      onChange={(e) =>
                        updateFrameAt(activeIndex, {
                          bullets: e.target.value.split('\n'),
                        })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-700 bg-[#070B14] text-xs text-white leading-relaxed focus:outline-none focus:border-[#60A5FA]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      Narrator script / speaker notes
                    </span>
                    <textarea
                      rows={4}
                      value={activeFrame.speakerNotes}
                      onChange={(e) =>
                        updateFrameAt(activeIndex, { speakerNotes: e.target.value })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-700 bg-[#070B14] text-xs text-white leading-relaxed focus:outline-none focus:border-[#60A5FA]"
                    />
                  </label>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Select a topic number above (or click a card on the canvas) to edit its headline, bullet points, and narrator script.
                </p>
              )}
            </aside>
          )}

          {/* Rehearsal Coach Side Drawer */}
          {rehearseOpen && (
            <aside className="w-80 sm:w-96 border-l border-slate-800 bg-[#0D1322] text-slate-100 p-4 overflow-y-auto space-y-4 shrink-0 z-20">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">
                  AI Rehearsal Coach
                </h3>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {rehearsalElapsed}s
                </span>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Practice presenting {activeFrame ? `"${activeFrame.title}"` : 'your first topic'} out loud. ONENU tracks pacing and compares delivery against your speaker notes.
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartRehearsal}
                  disabled={!getSpeechRecCtor()}
                  className={`flex-1 min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors ${
                    isRehearsing
                      ? 'bg-red-600 text-white hover:bg-red-500'
                      : 'bg-[#0F52BA] text-white hover:bg-[#1D4ED8]'
                  }`}
                >
                  {isRehearsing ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isRehearsing ? 'Stop listening' : 'Start speaking'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReviewRehearsal}
                  disabled={!rehearsalTranscript.trim() || isScoringRehearsal}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white disabled:opacity-45"
                >
                  {isScoringRehearsal ? 'Reviewing…' : 'Coach me'}
                </button>
              </div>

              {rehearsalTranscript && (
                <div className="rounded-xl border border-slate-800 bg-[#090E1A] p-3 text-xs text-slate-300 leading-relaxed max-h-36 overflow-y-auto">
                  {rehearsalTranscript}
                </div>
              )}

              {rehearsalFeedback && (
                <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3.5 space-y-2.5 text-xs">
                  <div className="font-semibold text-emerald-300">
                    {rehearsalFeedback.paceNote} ({rehearsalFeedback.wpm} WPM)
                  </div>
                  {rehearsalFeedback.strengths.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-200 mb-1">What landed well</p>
                      <ul className="space-y-1 text-slate-300">
                        {rehearsalFeedback.strengths.map((s, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {rehearsalFeedback.improvements.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-200 mb-1">Tighten next take</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {rehearsalFeedback.improvements.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-sky-300 pt-1 border-t border-emerald-900/50">
                    Cue: {rehearsalFeedback.nextCue}
                  </p>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* Bottom Speaker Notes & Spatial Flight Controls */}
      {deck && (
        <footer
          className={`border-t ${themePalette.headerBorder} ${themePalette.footerBg} backdrop-blur-md px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {narratorState === 'speaking' ? (
              <div className="flex items-end gap-[2px] h-4 w-4 shrink-0" aria-hidden="true">
                {[0, 120, 240].map((delay, i) => (
                  <span
                    key={i}
                    className="w-[3px] h-full rounded-full animate-onenu-wave"
                    style={{
                      backgroundColor: themePalette.pathActive,
                      animationDelay: `${delay}ms`,
                    }}
                  />
                ))}
              </div>
            ) : (
              <Volume2 className={`w-4 h-4 shrink-0 ${themePalette.textMuted}`} />
            )}
            <p className={`text-xs sm:text-[13px] truncate ${themePalette.textMuted}`}>
              {activeSubtopic
                ? `${activeSubtopic.label}: ${activeSubtopic.detail}`
                : activeFrame
                  ? activeFrame.speakerNotes
                  : deck.overviewNote || 'Click any topic to fly in, or press Narrate for a guided voice tour.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={goPrev}
              className={`min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border text-xs font-medium ${
                themePalette.isLight
                  ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                  : 'border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-200'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              className="min-h-[34px] px-3 inline-flex items-center gap-1 rounded-lg bg-[#0F52BA] hover:bg-[#1D4ED8] text-xs font-medium text-white"
            >
              <span>{activeIndex < 0 ? 'Start zoom tour' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>
      )}
      {deck && activeFrame && detailLineIndex !== null && (
        <DetailErrorBoundary onBack={closeLineDetail}>
          <SlideDetailExplorer
            detail={activeFrame.lineDetails?.[String(detailLineIndex)] ?? null}
            lineText={activeFrame.bullets[detailLineIndex] || ''}
            lineIndex={detailLineIndex}
            totalLines={activeFrame.bullets.length}
            slideTitle={activeFrame.title}
            slideNumber={activeIndex + 1}
            hasNextSlide={activeIndex < spaciousFrames.length - 1}
            isLoading={detailLoading}
            error={detailError}
            accentColor={
              activeFrame.clusterColor || deck.brand.primaryColor || themePalette.pathActive
            }
            secondaryColor={deck.brand.accentColor || '#2DD4BF'}
            themeIsLight={themePalette.isLight}
            isSpeaking={detailSpeechState === 'speaking'}
            isLoadingSpeech={detailSpeechState === 'loading'}
            onBack={closeLineDetail}
            onPrevLine={() => {
              if (detailLineIndex > 0) {
                void openLineDetail(activeIndex, detailLineIndex - 1);
              }
            }}
            onNext={() => {
              if (detailLineIndex < activeFrame.bullets.length - 1) {
                void openLineDetail(activeIndex, detailLineIndex + 1);
              } else {
                closeLineDetail();
                flyToFrame(
                  activeIndex < spaciousFrames.length - 1 ? activeIndex + 1 : -1,
                  null
                );
              }
            }}
            onRetry={() => void openLineDetail(activeIndex, detailLineIndex, true)}
            onListen={handleListenDetail}
          />
        </DetailErrorBoundary>
      )}
    </div>
  );
}
