export interface ChatImage {
  id: string;
  mimeType: string;
  /** Raw base64 data (no data: prefix) for API payloads */
  data: string;
  /** Preview URL built from data URI for rendering and localStorage */
  previewUrl: string;
  label: string;
  source: 'screen' | 'upload' | 'camera' | 'paste' | 'generated';
  capturedAt: number;
}

export interface GroundingSource {
  url: string;
  title: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  shortName: string;
  modelLabel: string;
  envVar: string;
  configured: boolean;
  isBuiltIn?: boolean;
  hasUserKey?: boolean;
  supportsVision: boolean;
  supportsWeb: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  images?: ChatImage[];
  sources?: GroundingSource[];
  usedWeb?: boolean;
  providerId?: string;
  providerName?: string;
  error?: string;
  checkedSteps?: Record<string, boolean>;
  feedback?: 'up' | 'down' | null;
  createdAt: number;
}

export type ConversationMoodId = 'companion' | 'brainstorm' | 'focus' | 'unwinding' | 'mentor';

export interface ChatThread {
  id: string;
  title: string;
  workspaceId?: string;
  mood?: ConversationMoodId;
  pinned?: boolean;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface SavedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'text' | 'pdf' | 'image';
  /** Raw UTF-8 content for text/code/csv/markdown files */
  textContent?: string;
  /** Raw base64 content (no data: prefix) for PDFs and images */
  data?: string;
  /** Data URL preview for images */
  previewUrl?: string;
  /** When true, ONENU includes this file in chat context */
  enabled: boolean;
  addedAt: number;
}

export type BrandFontPairing = 'Outfit' | 'DM Sans' | 'Playfair Display' | 'JetBrains Mono';

export interface WorkspaceBrandKit {
  primaryColor: string;
  accentColor: string;
  fontPairing: BrandFontPairing;
  tagline: string;
  logoDataUrl?: string;
}

export interface Workspace {
  id: string;
  name: string;
  instructions: string;
  brandPrimary?: string;
  brandAccent?: string;
  brandFont?: BrandFontPairing;
  brandTagline?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PinnedMemory {
  id: string;
  fact: string;
  workspaceId: string;
  createdAt: number;
}

export type DeviceKind = 'desktop' | 'mobile' | 'tablet';

export interface DeviceHandoff {
  id: string;
  title: string;
  prompt: string;
  threadId: string;
  sourceDevice: DeviceKind;
  status: 'pending' | 'opened';
  createdAt: number;
  updatedAt: number;
}

export interface CanvasDocument {
  id: string;
  title: string;
  content: string;
  sourceMessageId?: string;
  updatedAt: number;
}

export interface WorkspaceDriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface WorkspaceEmailSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

export type WorkspaceMutationAction =
  | {
      kind: 'create_doc';
      title: string;
      content: string;
    }
  | {
      kind: 'create_draft';
      to: string;
      subject: string;
      body: string;
    }
  | {
      kind: 'send_email';
      to: string;
      subject: string;
      body: string;
    }
  | {
      kind: 'create_event';
      summary: string;
      startIso: string;
      endIso: string;
      location: string;
      description: string;
    };

/* ---------- Interactive Diagrams & Charts ---------- */

export type VisualBlockKind = 'flowchart' | 'timeline' | 'mindmap' | 'bar' | 'line' | 'pie';

export interface VisualDiagramNode {
  id: string;
  label: string;
  detail?: string;
}

export interface VisualDiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface VisualChartSeries {
  name: string;
  values: number[];
}

export interface VisualBlockData {
  kind: VisualBlockKind;
  title: string;
  subtitle?: string;
  /** For flowchart, timeline, and mindmap */
  nodes?: VisualDiagramNode[];
  edges?: VisualDiagramEdge[];
  /** For bar, line, and pie */
  labels?: string[];
  series?: VisualChartSeries[];
  unit?: string;
}

/* ---------- Prezi-Style Spatial Slide Studio ---------- */

export type PreziThemeId =
  | 'obsidian-cinema'
  | 'editorial-light'
  | 'warm-documentary'
  | 'bold-keynote';

export interface PreziSubtopic {
  id: string;
  label: string;
  headline: string;
  detail: string;
  metric?: {
    value: string;
    label: string;
  };
}

export type SlideDetailKind =
  | 'illustration'
  | 'infographic'
  | 'map'
  | 'comparison'
  | 'timeline'
  | 'example';

export interface SlideDetailMetric {
  value: string;
  label: string;
  detail?: string;
}

export interface SlideDetailMapPin {
  name: string;
  region?: string;
  lat: number;
  lng: number;
  stat?: string;
  note: string;
}

export interface SlideDetailExample {
  title: string;
  context: string;
  summary: string;
  impact?: string;
}

export interface SlideDetailComparison {
  label: string;
  before: string;
  after: string;
  insight?: string;
}

export interface SlideDetailIllustrationSpec {
  motif: 'orbit' | 'horizon' | 'network' | 'layers' | 'compass' | 'growth';
  centerLabel: string;
  orbitLabels: string[];
  accentCaption?: string;
}

export interface SlideDetailView {
  lineText: string;
  kind: SlideDetailKind;
  badge: string;
  headline: string;
  subheadline: string;
  narrative: string;
  talkingPoint: string;
  keyTakeaway: string;
  metrics?: SlideDetailMetric[];
  mapPins?: SlideDetailMapPin[];
  examples?: SlideDetailExample[];
  comparisons?: SlideDetailComparison[];
  illustrationSpec?: SlideDetailIllustrationSpec;
  visual?: VisualBlockData;
  sources?: GroundingSource[];
  createdAt: number;
}

export interface PreziFrame {
  id: string;
  kicker: string;
  title: string;
  bullets: string[];
  calloutMetric?: {
    value: string;
    label: string;
  };
  visual?: VisualBlockData;
  subtopics?: PreziSubtopic[];
  /** Cached immersive detail views keyed by bullet line index ("0", "1", ...) */
  lineDetails?: Record<string, SlideDetailView>;
  speakerNotes: string;
  /** Normalized 2D spatial overview coordinates (-1800..1800) */
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
  clusterColor?: string;
}

export interface PreziDeck {
  id: string;
  title: string;
  subtitle: string;
  overviewNote: string;
  theme?: PreziThemeId;
  sceneId?: string;
  sceneBlur?: number;
  sceneDim?: number;
  scenePaused?: boolean;
  sceneAutoMatch?: boolean;
  atmosphereLevel?: number;
  brand: WorkspaceBrandKit;
  frames: PreziFrame[];
  polishedDoc?: string;
  reportOverview?: string;
  originalTranscript?: string;
  createdAt: number;
}

/* ---------- All-Format Document Studio ---------- */

export type DocumentExportFormat = 'docx' | 'pdf' | 'md' | 'html' | 'txt' | 'xlsx' | 'csv';

export interface StructuredDocTable {
  headers: string[];
  rows: string[][];
}

export interface StructuredDocSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  checklist?: string[];
  table?: StructuredDocTable;
  visual?: VisualBlockData;
}

export type DocStudioType =
  | 'general'
  | 'formal-letter'
  | 'lesson-note'
  | 'board-proposal'
  | 'invoice-sheet'
  | 'web-handout';

export interface StructuredDocData {
  id: string;
  title: string;
  subtitle?: string;
  summary: string;
  docType?: DocStudioType;
  workspaceName?: string;
  brand: WorkspaceBrandKit;
  sections: StructuredDocSection[];
  sources?: GroundingSource[];
  createdAt: number;
}

/* ---------- Live Meeting & Lecture Co-Pilot ---------- */

export interface MeetingActionItem {
  id: string;
  text: string;
  owner?: string;
  done: boolean;
}

export interface MeetingDigest {
  summary: string;
  topics: Array<{
    title: string;
    points: string[];
  }>;
  actionItems: MeetingActionItem[];
  suggestedEmail?: {
    to: string;
    subject: string;
    body: string;
  };
  suggestedEvent?: {
    summary: string;
    durationMinutes: number;
    description: string;
  };
}

/* ---------- Deep Multi-Source Research Dossier ---------- */

export interface ResearchDossier {
  id: string;
  topic: string;
  executiveSummary: string;
  keyFindings: string[];
  sections: StructuredDocSection[];
  sources: GroundingSource[];
  createdAt: number;
}

/* ---------- Persistent Studio Work History ---------- */

export type StudioItemKind = 'slides' | 'document' | 'meeting' | 'research';

export interface MeetingRecord {
  id: string;
  title: string;
  transcript: string;
  elapsedSec: number;
  digest: MeetingDigest | null;
  polishedNotes?: string;
  workspaceName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface StudioHistoryItem {
  id: string;
  kind: StudioItemKind;
  title: string;
  summary: string;
  workspaceId: string;
  tags?: string[];
  payload: PreziDeck | StructuredDocData | MeetingRecord | ResearchDossier;
  createdAt: number;
  updatedAt: number;
}

/* ---------- Shareable Read-Only Links ---------- */

export type ShareableStudioKind = 'slides' | 'document' | 'research';

export interface SharedStudioRecord {
  id: string;
  kind: ShareableStudioKind;
  title: string;
  summary: string;
  payload: PreziDeck | StructuredDocData | ResearchDossier;
  createdAt: number;
}

/* ---------- Gentle Check-Ins & Reminders ---------- */

export type ReminderSourceKind = 'manual' | 'meeting' | 'voice' | 'chat';

export interface ReminderItem {
  id: string;
  title: string;
  note: string;
  dueAtMs: number;
  sourceKind: ReminderSourceKind;
  sourceId: string;
  status: 'open' | 'done';
  createdAt: number;
  updatedAt: number;
}

/* ---------- Per-Workspace Project Task Checklists ---------- */

export interface WorkspaceTask {
  id: string;
  title: string;
  workspaceId: string;
  done: boolean;
  createdAt: number;
  updatedAt: number;
}


