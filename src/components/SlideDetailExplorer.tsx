import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronLeft,
  Compass,
  GitCompareArrows,
  Globe,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  SlideDetailIllustrationSpec,
  SlideDetailKind,
  SlideDetailMapPin,
  SlideDetailView,
} from '../types/chat';
import { VisualBlockRenderer } from './VisualBlockRenderer';

interface SlideDetailExplorerProps {
  detail: SlideDetailView | null;
  lineText: string;
  lineIndex: number;
  totalLines: number;
  slideTitle: string;
  slideNumber: number;
  hasNextSlide: boolean;
  isLoading: boolean;
  error: string | null;
  accentColor: string;
  secondaryColor?: string;
  themeIsLight?: boolean;
  isSpeaking?: boolean;
  isLoadingSpeech?: boolean;
  readOnly?: boolean;
  onBack: () => void;
  onPrevLine: () => void;
  onNext: () => void;
  onRetry?: () => void;
  onListen?: (text: string) => void;
}

const KIND_META: Record<SlideDetailKind, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  map: { label: 'Interactive Map', icon: Globe },
  infographic: { label: 'Live Infographic', icon: BarChart3 },
  illustration: { label: 'Visual Story', icon: Sparkles },
  comparison: { label: 'Before & After', icon: GitCompareArrows },
  timeline: { label: 'Timeline Deep Dive', icon: Layers },
  example: { label: 'Case Studies', icon: BookOpen },
};

/** Simplified world continent silhouettes (equirectangular 1000x500) */
const WORLD_CONTINENTS = [
  // North America
  'M 95,88 L 165,62 L 248,68 L 285,112 L 262,158 L 222,175 L 210,205 L 238,228 L 228,242 L 195,212 L 178,185 L 140,168 L 118,136 Z',
  // Greenland
  'M 308,42 L 368,38 L 382,66 L 348,88 L 315,74 Z',
  // South America
  'M 238,248 L 292,256 L 330,295 L 314,352 L 288,402 L 265,442 L 252,438 L 258,382 L 240,332 L 230,288 Z',
  // Europe
  'M 455,78 L 518,64 L 566,76 L 575,112 L 542,135 L 495,142 L 458,134 L 444,108 Z',
  // Africa
  'M 452,154 L 520,148 L 566,174 L 592,224 L 574,274 L 546,342 L 520,378 L 496,368 L 484,306 L 462,254 L 436,216 L 438,182 Z',
  // Middle East & Asia
  'M 564,116 L 622,82 L 732,74 L 832,96 L 854,136 L 806,176 L 778,218 L 738,236 L 708,214 L 688,242 L 664,218 L 626,188 L 572,172 L 552,144 Z',
  // Japan / Indonesia hints
  'M 848,144 L 866,138 L 860,176 L 842,172 Z',
  'M 738,266 L 792,268 L 808,284 L 748,284 Z',
  // Australia
  'M 792,312 L 866,304 L 908,338 L 892,386 L 842,394 L 796,366 Z',
  // Madagascar
  'M 594,312 L 606,308 L 602,344 L 590,342 Z',
];

function projectLatLng(lat: number, lng: number): { x: number; y: number } {
  const safeLat = Math.max(-80, Math.min(82, Number.isFinite(lat) ? lat : 0));
  const safeLng = Math.max(-180, Math.min(180, Number.isFinite(lng) ? lng : 0));
  return {
    x: ((safeLng + 180) / 360) * 1000,
    y: ((90 - safeLat) / 180) * 500,
  };
}

function InteractiveWorldMap({
  pins,
  accentColor,
  secondaryColor,
  isLight,
}: {
  pins: SlideDetailMapPin[];
  accentColor: string;
  secondaryColor: string;
  isLight: boolean;
}) {
  const [selectedPinIdx, setSelectedPinIdx] = useState(0);
  const projected = useMemo(
    () =>
      pins.map((p, idx) => ({
        ...p,
        idx,
        ...projectLatLng(p.lat, p.lng),
      })),
    [pins]
  );

  const activePin = projected[selectedPinIdx] ?? projected[0];

  return (
    <div
      className={`rounded-3xl border overflow-hidden shadow-2xl ${
        isLight
          ? 'bg-slate-950 border-slate-300 text-slate-100'
          : 'bg-[#060B16] border-white/12 text-slate-100'
      }`}
    >
      <div className="relative w-full aspect-[2/1] max-h-[380px] overflow-hidden">
        <svg viewBox="0 0 1000 500" className="w-full h-full block" role="img" aria-label="Interactive regional map">
          <defs>
            <radialGradient id="onenu-map-glow" cx="50%" cy="48%" r="60%">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor="#040812" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="onenu-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.85" />
              <stop offset="100%" stopColor={secondaryColor} stopOpacity="0.95" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="1000" height="500" fill="#060C19" />
          <rect x="0" y="0" width="1000" height="500" fill="url(#onenu-map-glow)" />

          {/* Subtle Latitude / Longitude Grid */}
          {[100, 200, 300, 400].map((y) => (
            <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="rgba(148,163,184,0.1)" strokeDasharray="4 8" />
          ))}
          {[166, 333, 500, 666, 833].map((x) => (
            <line key={`lng-${x}`} x1={x} y1="0" x2={x} y2="500" stroke="rgba(148,163,184,0.08)" strokeDasharray="4 8" />
          ))}

          {/* Continents */}
          {WORLD_CONTINENTS.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="rgba(30, 41, 59, 0.85)"
              stroke="rgba(148, 163, 184, 0.28)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          ))}

          {/* Curved Connecting Flight Arcs */}
          {projected.slice(0, -1).map((a, i) => {
            const b = projected[i + 1];
            const mx = (a.x + b.x) / 2;
            const dist = Math.hypot(b.x - a.x, b.y - a.y);
            const my = Math.min(a.y, b.y) - Math.min(110, dist * 0.24);
            return (
              <path
                key={`arc-${i}`}
                d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                fill="none"
                stroke="url(#onenu-arc-grad)"
                strokeWidth="2.5"
                strokeDasharray="7 8"
                className="animate-onenu-flight"
                opacity="0.88"
              />
            );
          })}

          {/* Glowing Interactive Pins */}
          {projected.map((pin) => {
            const isSel = pin.idx === selectedPinIdx;
            return (
              <g
                key={`${pin.name}-${pin.idx}`}
                onClick={() => setSelectedPinIdx(pin.idx)}
                className="cursor-pointer"
              >
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={isSel ? 24 : 15}
                  fill={isSel ? secondaryColor : accentColor}
                  opacity={isSel ? 0.28 : 0.16}
                >
                  <animate
                    attributeName="r"
                    values={isSel ? '16;30;16' : '11;19;11'}
                    dur={isSel ? '2.2s' : '3.2s'}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.4;0.08;0.4"
                    dur={isSel ? '2.2s' : '3.2s'}
                    repeatCount="indefinite"
                  />
                </circle>
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={isSel ? 8.5 : 6}
                  fill={isSel ? '#FFFFFF' : accentColor}
                  stroke={isSel ? secondaryColor : '#FFFFFF'}
                  strokeWidth={isSel ? 3.5 : 2}
                />
                <g transform={`translate(${pin.x}, ${pin.y - 16})`}>
                  <rect
                    x={-Math.max(46, Math.min(90, pin.name.length * 4.2 + 16))}
                    y="-22"
                    width={Math.max(92, Math.min(180, pin.name.length * 8.4 + 32))}
                    height="22"
                    rx="11"
                    fill={isSel ? accentColor : 'rgba(15,23,42,0.88)'}
                    stroke={isSel ? '#FFFFFF' : 'rgba(148,163,184,0.35)'}
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="-7"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill="#FFFFFF"
                  >
                    {pin.name.slice(0, 20)}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Pin Selector Strip & Active Callout */}
      <div className="p-4 sm:p-5 border-t border-white/10 bg-[#0A1122] space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {projected.map((pin) => {
            const active = pin.idx === selectedPinIdx;
            return (
              <button
                key={pin.idx}
                type="button"
                onClick={() => setSelectedPinIdx(pin.idx)}
                className={`min-h-[30px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? 'text-white shadow-md'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                style={active ? { backgroundColor: accentColor } : undefined}
              >
                <MapPin className="w-3 h-3" />
                <span>{pin.name}</span>
              </button>
            );
          })}
        </div>

        {activePin && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-base font-bold text-white">
                  {activePin.name}
                </span>
                {activePin.region && (
                  <span className="text-xs text-slate-400">· {activePin.region}</span>
                )}
              </div>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                {activePin.note}
              </p>
            </div>
            {activePin.stat && (
              <div
                className="shrink-0 rounded-2xl px-4 py-2.5 border border-white/15 bg-white/5 text-left sm:text-right"
              >
                <div className="font-display text-lg font-bold text-white tabular-nums">
                  {activePin.stat}
                </div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Highlight
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CinematicIllustrationScene({
  spec,
  accentColor,
  secondaryColor,
}: {
  spec: SlideDetailIllustrationSpec;
  accentColor: string;
  secondaryColor: string;
}) {
  const nodes = (spec.orbitLabels || []).slice(0, 6);
  const centerLabel = spec.centerLabel || 'Core Idea';

  return (
    <div className="relative rounded-3xl border border-white/12 bg-[#070D1B] overflow-hidden shadow-2xl">
      <svg
        viewBox="0 0 860 340"
        className="w-full h-auto max-h-[340px] block"
        role="img"
        aria-label={centerLabel}
      >
        <defs>
          <radialGradient id="onenu-scene-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.34" />
            <stop offset="55%" stopColor={secondaryColor} stopOpacity="0.12" />
            <stop offset="100%" stopColor="#070D1B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="onenu-beam" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentColor} />
            <stop offset="100%" stopColor={secondaryColor} />
          </linearGradient>
        </defs>

        <rect width="860" height="340" fill="#070D1B" />
        <ellipse cx="430" cy="170" rx="340" ry="165" fill="url(#onenu-scene-halo)" />

        {/* Decorative stars / dust */}
        {[
          [92, 62], [164, 240], [220, 86], [718, 72], [776, 198], [670, 276],
          [116, 168], [748, 128], [312, 44], [552, 294],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={i % 2 === 0 ? 2 : 1.4} fill="#FFFFFF" opacity={0.35 + (i % 3) * 0.15} />
        ))}

        {spec.motif === 'layers' && (
          <g>
            {[0, 1, 2, 3].map((idx) => {
              const y = 78 + idx * 54;
              const w = 520 - idx * 58;
              const x = 430 - w / 2;
              const label = nodes[idx] || (idx === 0 ? centerLabel : '');
              return (
                <g key={idx}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height="40"
                    rx="14"
                    fill={idx === 0 ? accentColor : 'rgba(30,41,59,0.72)'}
                    stroke={idx % 2 === 0 ? accentColor : secondaryColor}
                    strokeWidth="1.5"
                    opacity={1 - idx * 0.1}
                  />
                  <text
                    x="430"
                    y={y + 25}
                    textAnchor="middle"
                    fontSize={idx === 0 ? '14' : '12.5'}
                    fontWeight="600"
                    fill="#FFFFFF"
                  >
                    {label.slice(0, 34)}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {spec.motif === 'growth' && (
          <g>
            <path
              d="M 100 268 Q 260 250 380 198 T 748 74"
              fill="none"
              stroke="url(#onenu-beam)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M 100 268 Q 260 250 380 198 T 748 74 L 748 292 L 100 292 Z"
              fill={accentColor}
              opacity="0.12"
            />
            {(nodes.length ? nodes : [centerLabel]).slice(0, 5).map((lbl, idx, arr) => {
              const t = arr.length > 1 ? idx / (arr.length - 1) : 0.5;
              const cx = 130 + t * 590;
              const cy = 258 - Math.pow(t, 1.2) * 168;
              return (
                <g key={idx}>
                  <circle cx={cx} cy={cy} r="9" fill="#FFFFFF" stroke={secondaryColor} strokeWidth="3.5" />
                  <text x={cx} y={cy - 18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#F8FAFC">
                    {lbl.slice(0, 18)}
                  </text>
                </g>
              );
            })}
            <text x="430" y="318" textAnchor="middle" fontSize="13" fontWeight="600" fill="rgba(226,232,240,0.8)">
              {centerLabel.slice(0, 42)}
            </text>
          </g>
        )}

        {spec.motif === 'horizon' && (
          <g>
            <circle cx="430" cy="210" r="108" fill="url(#onenu-beam)" opacity="0.22" />
            <circle cx="430" cy="210" r="76" fill={accentColor} opacity="0.32" />
            <path d="M 0 218 Q 215 186 430 214 T 860 210 L 860 340 L 0 340 Z" fill="#0C172B" opacity="0.92" />
            <line x1="80" y1="214" x2="780" y2="214" stroke={secondaryColor} strokeWidth="1.5" strokeOpacity="0.6" />
            <text x="430" y="160" textAnchor="middle" fontSize="22" fontWeight="700" fill="#FFFFFF">
              {centerLabel.slice(0, 28)}
            </text>
            {nodes.slice(0, 4).map((lbl, idx, arr) => {
              const x = 160 + (idx / Math.max(1, arr.length - 1)) * 540;
              return (
                <g key={idx}>
                  <rect x={x - 74} y="246" width="148" height="42" rx="12" fill="rgba(15,23,42,0.88)" stroke="rgba(148,163,184,0.32)" />
                  <text x={x} y="271" textAnchor="middle" fontSize="12" fontWeight="600" fill="#E2E8F0">
                    {lbl.slice(0, 20)}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {(spec.motif === 'orbit' || spec.motif === 'network' || spec.motif === 'compass') && (
          <g>
            <ellipse cx="430" cy="170" rx="250" ry="118" fill="none" stroke="rgba(148,163,184,0.22)" strokeDasharray="6 8" />
            <ellipse cx="430" cy="170" rx="164" ry="86" fill="none" stroke={accentColor} strokeOpacity="0.35" strokeWidth="1.5" />

            {spec.motif === 'compass' && (
              <>
                <line x1="430" y1="30" x2="430" y2="310" stroke="rgba(148,163,184,0.22)" strokeWidth="1.5" />
                <line x1="150" y1="170" x2="710" y2="170" stroke="rgba(148,163,184,0.22)" strokeWidth="1.5" />
              </>
            )}

            {nodes.map((lbl, idx) => {
              const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
              const rx = spec.motif === 'network' ? 255 : 246;
              const ry = spec.motif === 'network' ? 112 : 114;
              const x = 430 + Math.cos(angle) * rx;
              const y = 170 + Math.sin(angle) * ry;
              return (
                <g key={idx}>
                  <line
                    x1="430"
                    y1="170"
                    x2={x}
                    y2={y}
                    stroke={idx % 2 === 0 ? accentColor : secondaryColor}
                    strokeWidth="2"
                    strokeOpacity="0.55"
                    strokeDasharray={spec.motif === 'orbit' ? '5 6' : undefined}
                  />
                  <rect
                    x={x - 76}
                    y={y - 22}
                    width="152"
                    height="44"
                    rx="14"
                    fill="rgba(15, 23, 42, 0.92)"
                    stroke={idx % 2 === 0 ? accentColor : secondaryColor}
                    strokeWidth="1.6"
                  />
                  <text
                    x={x}
                    y={y + 4}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill="#F8FAFC"
                  >
                    {lbl.slice(0, 21)}
                  </text>
                </g>
              );
            })}

            <circle cx="430" cy="170" r="68" fill="url(#onenu-beam)" opacity="0.22" />
            <circle cx="430" cy="170" r="56" fill="#0F172A" stroke={accentColor} strokeWidth="3" />
            <text x="430" y="174" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#FFFFFF">
              {centerLabel.slice(0, 18)}
            </text>
          </g>
        )}
      </svg>

      {spec.accentCaption && (
        <div className="px-5 py-2.5 border-t border-white/10 bg-black/25 text-xs text-slate-300 flex items-center gap-2">
          <Compass className="w-3.5 h-3.5 shrink-0" style={{ color: secondaryColor }} />
          <span>{spec.accentCaption}</span>
        </div>
      )}
    </div>
  );
}

export function SlideDetailExplorer({
  detail,
  lineText,
  lineIndex,
  totalLines,
  slideTitle,
  slideNumber,
  hasNextSlide,
  isLoading,
  error,
  accentColor,
  secondaryColor = '#2DD4BF',
  themeIsLight = false,
  isSpeaking = false,
  isLoadingSpeech = false,
  readOnly = false,
  onBack,
  onPrevLine,
  onNext,
  onRetry,
  onListen,
}: SlideDetailExplorerProps) {
  const isLastLine = lineIndex >= totalLines - 1;
  const KindIcon = detail ? KIND_META[detail.kind]?.icon || Sparkles : Sparkles;
  const kindLabel = detail ? detail.badge || KIND_META[detail.kind]?.label || 'Deep Dive' : 'Deep Dive';

  const bgSurface = themeIsLight
    ? 'bg-gradient-to-br from-white via-slate-50 to-sky-50/90 text-slate-900'
    : 'bg-gradient-to-br from-[#070B16] via-[#0B1328] to-[#080F20] text-slate-100';

  const cardSurface = themeIsLight
    ? 'bg-white/90 border-slate-200 text-slate-800 shadow-sm'
    : 'bg-white/[0.045] border-white/10 text-slate-100';

  const mutedText = themeIsLight ? 'text-slate-600' : 'text-slate-300/85';

  return (
    <div
      className={`fixed inset-0 z-[70] flex flex-col ${bgSurface} animate-onenu-pop`}
      role="dialog"
      aria-modal="true"
      aria-label={`Deep dive: ${lineText}`}
    >
      {/* Ambient cinematic light orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full blur-[120px] opacity-25"
        style={{ background: accentColor }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-[440px] h-[440px] rounded-full blur-[120px] opacity-20"
        style={{ background: secondaryColor }}
      />

      {/* Top Presenter Bar */}
      <header
        className={`relative z-10 h-14 px-4 sm:px-6 border-b flex items-center justify-between gap-3 shrink-0 backdrop-blur-md ${
          themeIsLight
            ? 'bg-white/80 border-slate-200'
            : 'bg-[#070C18]/80 border-white/10'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className={`min-h-[34px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors shrink-0 ${
              themeIsLight
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                : 'bg-white/8 hover:bg-white/15 text-slate-100'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back to slide</span>
          </button>
          <div className="hidden sm:flex items-center gap-2 min-w-0 text-xs">
            <span className="font-semibold opacity-65 tabular-nums shrink-0">
              Topic {String(slideNumber).padStart(2, '0')}
            </span>
            <span className="opacity-35">/</span>
            <span className="truncate font-medium opacity-90">{slideTitle}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {detail && onListen && (
            <button
              type="button"
              onClick={() => onListen(detail.talkingPoint || detail.narrative)}
              className={`min-h-[34px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                isSpeaking
                  ? 'bg-rose-600 text-white'
                  : themeIsLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    : 'bg-white/10 hover:bg-white/18 text-white'
              }`}
            >
              {isLoadingSpeech ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSpeaking ? (
                <Square className="w-3 h-3 fill-current" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>{isLoadingSpeech ? 'Voice…' : isSpeaking ? 'Stop' : 'Listen'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            aria-label="Close deep dive"
            className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center transition-colors ${
              themeIsLight ? 'hover:bg-slate-200 text-slate-600' : 'hover:bg-white/10 text-slate-300'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Immersive Canvas */}
      <main className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-9 scroll-thin">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Quoted Trigger Line */}
          <div className="space-y-3 animate-onenu-rise">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] px-2.5 py-1 rounded-md text-white"
                style={{ backgroundColor: accentColor }}
              >
                <KindIcon className="w-3.5 h-3.5" />
                <span>{kindLabel}</span>
              </span>
              <span className={`text-xs font-medium tabular-nums ${mutedText}`}>
                Point {lineIndex + 1} of {totalLines}
              </span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.12] tracking-tight">
              {detail ? detail.headline : lineText}
            </h2>

            {detail?.subheadline ? (
              <p className={`text-base sm:text-lg max-w-3xl leading-relaxed ${mutedText}`}>
                {detail.subheadline}
              </p>
            ) : (
              <p className={`text-sm italic opacity-75 ${mutedText}`}>
                Exploring: “{lineText}”
              </p>
            )}
          </div>

          {/* Loading State */}
          {isLoading && (
            <div className={`rounded-3xl border p-10 sm:p-14 text-center space-y-4 ${cardSurface}`}>
              <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
                <div
                  className="absolute inset-0 rounded-full opacity-25 animate-ping"
                  style={{ backgroundColor: accentColor }}
                />
                <Loader2 className="w-7 h-7 animate-spin" style={{ color: accentColor }} />
              </div>
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold">
                  Crafting visual story…
                </p>
                <p className={`text-sm ${mutedText}`}>
                  Building maps, illustrations, examples, and talking points for this line.
                </p>
              </div>
            </div>
          )}

          {/* Error State */}
          {!isLoading && error && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 text-rose-100 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-display font-semibold text-sm">Could not load this deep dive</p>
                <p className="text-xs text-rose-200/85">{error}</p>
              </div>
              {!readOnly && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-[36px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Try again</span>
                </button>
              )}
            </div>
          )}

          {/* Rich Visual Stage */}
          {!isLoading && !error && detail && (
            <div className="space-y-6">
              {/* Primary Hero Visual: Map, Illustration, or Live Chart */}
              {detail.kind === 'map' && detail.mapPins && detail.mapPins.length > 0 && (
                <div className="animate-onenu-pop">
                  <InteractiveWorldMap
                    pins={detail.mapPins}
                    accentColor={accentColor}
                    secondaryColor={secondaryColor}
                    isLight={themeIsLight}
                  />
                </div>
              )}

              {detail.kind !== 'map' && detail.visual && (
                <div className="animate-onenu-pop rounded-3xl overflow-hidden shadow-2xl border border-white/10">
                  <VisualBlockRenderer
                    visual={detail.visual}
                    primaryColor={accentColor}
                    accentColor={secondaryColor}
                  />
                </div>
              )}

              {detail.illustrationSpec &&
                !(detail.kind === 'map' && detail.mapPins?.length) && (
                  <div className="animate-onenu-rise">
                    <CinematicIllustrationScene
                      spec={detail.illustrationSpec}
                      accentColor={accentColor}
                      secondaryColor={secondaryColor}
                    />
                  </div>
                )}

              {/* Kinetic Metrics Strip */}
              {detail.metrics && detail.metrics.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {detail.metrics.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-5 border-t-4 animate-onenu-rise ${cardSurface}`}
                      style={{
                        borderTopColor: idx % 2 === 0 ? accentColor : secondaryColor,
                        animationDelay: `${idx * 80}ms`,
                      }}
                    >
                      <div className="font-display text-3xl font-bold tabular-nums tracking-tight">
                        {m.value}
                      </div>
                      <div className="text-xs font-semibold uppercase tracking-wider mt-1 opacity-80">
                        {m.label}
                      </div>
                      {m.detail && (
                        <p className={`text-xs mt-1.5 leading-relaxed ${mutedText}`}>{m.detail}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Narrative Story & Key Takeaway */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className={`lg:col-span-2 rounded-3xl border p-6 space-y-2.5 ${cardSurface}`}>
                  <div
                    className="text-[11px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: accentColor }}
                  >
                    The Bigger Picture
                  </div>
                  <p className="text-[15px] sm:text-base leading-relaxed whitespace-pre-line">
                    {detail.narrative}
                  </p>
                </div>
                <div
                  className="rounded-3xl p-6 text-white flex flex-col justify-between shadow-xl"
                  style={{
                    background: `linear-gradient(145deg, ${accentColor} 0%, #0F172A 100%)`,
                  }}
                >
                  <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
                    Key Takeaway
                  </div>
                  <p className="font-display text-lg font-semibold leading-snug my-3">
                    {detail.keyTakeaway}
                  </p>
                  {detail.talkingPoint && (
                    <p className="text-xs text-white/80 leading-relaxed border-t border-white/15 pt-3">
                      Cue: “{detail.talkingPoint}”
                    </p>
                  )}
                </div>
              </div>

              {/* Before / After Comparison Matrix */}
              {detail.comparisons && detail.comparisons.length > 0 && (
                <div className="space-y-3">
                  <div
                    className="text-[11px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: secondaryColor }}
                  >
                    Then vs Now · Comparison
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {detail.comparisons.map((cmp, idx) => (
                      <div key={idx} className={`rounded-2xl border p-5 space-y-3 ${cardSurface}`}>
                        <div className="font-display text-sm font-bold">{cmp.label}</div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div
                            className={`rounded-xl p-3 ${
                              themeIsLight ? 'bg-slate-100 text-slate-700' : 'bg-white/5 text-slate-300'
                            }`}
                          >
                            <div className="text-[10px] uppercase tracking-wider font-bold opacity-60 mb-1">
                              Before
                            </div>
                            <p className="leading-relaxed">{cmp.before}</p>
                          </div>
                          <div
                            className="rounded-xl p-3 text-white"
                            style={{ backgroundColor: `${accentColor}CC` }}
                          >
                            <div className="text-[10px] uppercase tracking-wider font-bold text-white/80 mb-1">
                              After
                            </div>
                            <p className="leading-relaxed">{cmp.after}</p>
                          </div>
                        </div>
                        {cmp.insight && (
                          <p className={`text-xs leading-relaxed ${mutedText}`}>{cmp.insight}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Magazine-Style Real-World Examples Grid */}
              {detail.examples && detail.examples.length > 0 && (
                <div className="space-y-3">
                  <div
                    className="text-[11px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: accentColor }}
                  >
                    Real-World Examples
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {detail.examples.map((ex, idx) => (
                      <article
                        key={idx}
                        className={`rounded-2xl border p-5 flex flex-col justify-between gap-3 ${cardSurface}`}
                      >
                        <div className="space-y-1.5">
                          <div
                            className="text-[10.5px] font-bold uppercase tracking-wider"
                            style={{ color: secondaryColor }}
                          >
                            {ex.context}
                          </div>
                          <h4 className="font-display text-base font-bold leading-snug">
                            {ex.title}
                          </h4>
                          <p className={`text-xs sm:text-[13px] leading-relaxed ${mutedText}`}>
                            {ex.summary}
                          </p>
                        </div>
                        {ex.impact && (
                          <div
                            className={`pt-2.5 border-t text-xs font-semibold ${
                              themeIsLight
                                ? 'border-slate-200 text-slate-800'
                                : 'border-white/10 text-slate-100'
                            }`}
                          >
                            Impact: {ex.impact}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* Secondary Map if kind wasn't map but pins were included */}
              {detail.kind !== 'map' && detail.mapPins && detail.mapPins.length > 0 && (
                <InteractiveWorldMap
                  pins={detail.mapPins}
                  accentColor={accentColor}
                  secondaryColor={secondaryColor}
                  isLight={themeIsLight}
                />
              )}
            </div>
          )}

          {/* Read-only empty cached fallback */}
          {!isLoading && !error && !detail && readOnly && (
            <div className={`rounded-2xl border p-8 text-center text-sm ${cardSurface}`}>
              This line does not have a saved visual deep dive yet.
            </div>
          )}
        </div>
      </main>

      {/* Smooth Presenter Navigation Footer */}
      <footer
        className={`relative z-10 border-t px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0 backdrop-blur-md ${
          themeIsLight
            ? 'bg-white/90 border-slate-200'
            : 'bg-[#070C18]/90 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onPrevLine}
            disabled={lineIndex <= 0}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
              themeIsLight
                ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-100'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Prev point</span>
          </button>

          {/* Progress Dots */}
          <div className="hidden md:flex items-center gap-1.5 pl-2">
            {Array.from({ length: totalLines }).map((_, i) => (
              <span
                key={i}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: i === lineIndex ? 22 : 7,
                  backgroundColor:
                    i === lineIndex
                      ? accentColor
                      : themeIsLight
                        ? 'rgba(15,23,42,0.18)'
                        : 'rgba(255,255,255,0.22)',
                }}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onNext}
          className="min-h-[40px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all"
          style={{
            background: `linear-gradient(135deg, ${accentColor} 0%, ${secondaryColor} 145%)`,
          }}
        >
          <span>
            {isLastLine
              ? hasNextSlide
                ? 'Next slide'
                : 'Back to overview'
              : 'Next point'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
}
