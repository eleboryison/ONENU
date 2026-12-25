import React from 'react';
import { Pause, Play, Sparkles, X } from 'lucide-react';

export type LiveSceneCategory = 'nature' | 'atmospheric' | 'minimal';

export type LiveSceneId =
  | 'birds-dawn'
  | 'waterfall'
  | 'whispering-forest'
  | 'rain-glass'
  | 'autumn-leaves'
  | 'firefly-meadow'
  | 'midnight-aurora'
  | 'soft-bokeh'
  | 'starfield-drift'
  | 'golden-clouds'
  | 'ocean-waves'
  | 'frosted-mesh'
  | 'arch-grid'
  | 'warm-parchment'
  | 'clean-studio';

export interface LiveSceneDef {
  id: LiveSceneId;
  label: string;
  category: LiveSceneCategory;
  swatch: string;
  isLight?: boolean;
  keywords: string[];
}

export const LIVE_CANVAS_SCENES: LiveSceneDef[] = [
  // Living Nature
  {
    id: 'birds-dawn',
    label: 'Soaring Birds at Dawn',
    category: 'nature',
    swatch: 'linear-gradient(135deg, #1E293B 0%, #9A3412 52%, #FDBA74 100%)',
    keywords: ['freedom', 'vision', 'future', 'launch', 'rise', 'hope', 'leadership', 'morning', 'dawn', 'growth', 'bird'],
  },
  {
    id: 'waterfall',
    label: 'Cascading Waterfall',
    category: 'nature',
    swatch: 'linear-gradient(180deg, #064E3B 0%, #0E7490 55%, #CFFAFE 100%)',
    keywords: ['flow', 'cascade', 'energy', 'process', 'supply', 'stream', 'pipeline', 'water', 'nature'],
  },
  {
    id: 'whispering-forest',
    label: 'Whispering Forest',
    category: 'nature',
    swatch: 'linear-gradient(160deg, #052E16 0%, #14532D 55%, #3F6212 100%)',
    keywords: ['forest', 'climate', 'sustainability', 'green', 'eco', 'biology', 'environment', 'farm', 'tree'],
  },
  {
    id: 'rain-glass',
    label: 'Rain on Glass',
    category: 'nature',
    swatch: 'linear-gradient(160deg, #0F172A 0%, #1E3A5F 60%, #475569 100%)',
    keywords: ['rain', 'weather', 'reflection', 'calm', 'mental', 'health', 'mood', 'poetry', 'story'],
  },
  {
    id: 'autumn-leaves',
    label: 'Falling Autumn Leaves',
    category: 'nature',
    swatch: 'linear-gradient(150deg, #431407 0%, #9A3412 52%, #D97706 100%)',
    keywords: ['autumn', 'season', 'history', 'change', 'culture', 'harvest', 'literature', 'transition'],
  },
  {
    id: 'firefly-meadow',
    label: 'Firefly Meadow',
    category: 'nature',
    swatch: 'linear-gradient(180deg, #04131C 0%, #0B2D26 60%, #365314 100%)',
    keywords: ['magic', 'wonder', 'education', 'children', 'dream', 'night', 'creative', 'inspiration'],
  },
  // Atmospheric
  {
    id: 'midnight-aurora',
    label: 'Midnight Aurora',
    category: 'atmospheric',
    swatch: 'linear-gradient(135deg, #020617 0%, #0F766E 45%, #3B82F6 100%)',
    keywords: ['ai', 'tech', 'software', 'data', 'innovation', 'future', 'science', 'cyber', 'quantum'],
  },
  {
    id: 'soft-bokeh',
    label: 'Soft Floating Bokeh',
    category: 'atmospheric',
    swatch: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 50%, #F472B6 100%)',
    keywords: ['design', 'art', 'brand', 'marketing', 'product', 'event', 'celebration', 'media'],
  },
  {
    id: 'starfield-drift',
    label: 'Starfield Drift',
    category: 'atmospheric',
    swatch: 'linear-gradient(180deg, #020617 0%, #0F172A 58%, #1E293B 100%)',
    keywords: ['space', 'physics', 'math', 'astronomy', 'universe', 'strategy', 'research', 'theory'],
  },
  {
    id: 'golden-clouds',
    label: 'Golden Hour Clouds',
    category: 'atmospheric',
    swatch: 'linear-gradient(180deg, #1E293B 0%, #7C2D12 52%, #FDE68A 100%)',
    keywords: ['travel', 'tourism', 'aviation', 'community', 'wellness', 'spiritual', 'faith', 'sunset'],
  },
  {
    id: 'ocean-waves',
    label: 'Gentle Ocean Waves',
    category: 'atmospheric',
    swatch: 'linear-gradient(180deg, #082F49 0%, #0369A1 55%, #0C4A6E 100%)',
    keywords: ['ocean', 'sea', 'trade', 'shipping', 'global', 'logistics', 'marine', 'coast', 'wave'],
  },
  // Executive & Minimal
  {
    id: 'frosted-mesh',
    label: 'Frosted Glass Mesh',
    category: 'minimal',
    swatch: 'linear-gradient(135deg, #0F172A 0%, #1D4ED8 55%, #0EA5E9 100%)',
    keywords: ['executive', 'board', 'proposal', 'finance', 'report', 'quarterly', 'pitch'],
  },
  {
    id: 'arch-grid',
    label: 'Architectural Grid',
    category: 'minimal',
    swatch: 'linear-gradient(135deg, #111827 0%, #1F2937 100%)',
    keywords: ['architecture', 'engineering', 'system', 'blueprint', 'framework', 'code', 'model'],
  },
  {
    id: 'warm-parchment',
    label: 'Warm Parchment',
    category: 'minimal',
    swatch: 'linear-gradient(135deg, #F5EFE6 0%, #E7DCCB 100%)',
    isLight: true,
    keywords: ['essay', 'book', 'law', 'policy', 'classic', 'document', 'paper', 'editorial'],
  },
  {
    id: 'clean-studio',
    label: 'Clean Studio',
    category: 'minimal',
    swatch: 'linear-gradient(135deg, #0B0F17 0%, #1E293B 100%)',
    keywords: ['minimal', 'clean', 'focus', 'studio'],
  },
];

export const SCENE_CATEGORY_LABELS: Record<LiveSceneCategory, string> = {
  nature: 'Living Nature',
  atmospheric: 'Atmospheric',
  minimal: 'Executive & Minimal',
};

export function matchSceneToTopic(text: string): LiveSceneId {
  const hay = (text || '').toLowerCase();
  if (!hay.trim()) return 'midnight-aurora';
  let bestId: LiveSceneId = 'midnight-aurora';
  let bestScore = 0;
  for (const scene of LIVE_CANVAS_SCENES) {
    let score = 0;
    for (const kw of scene.keywords) {
      if (hay.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = scene.id;
    }
  }
  return bestId;
}

interface LiveCanvasSceneLayerProps {
  sceneId: LiveSceneId;
  blur?: number;
  dim?: number;
  atmosphereLevel?: number;
  paused?: boolean;
  isLightTheme?: boolean;
}

const BIRD_CONFIG = [
  { top: '18%', duration: '24s', delay: '0s', scale: 1 },
  { top: '23%', duration: '28s', delay: '-7s', scale: 0.72 },
  { top: '14%', duration: '31s', delay: '-14s', scale: 0.85 },
  { top: '28%', duration: '26s', delay: '-19s', scale: 0.65 },
  { top: '32%', duration: '34s', delay: '-4s', scale: 0.78 },
];

const RAIN_DROPS = Array.from({ length: 12 }, (_, i) => ({
  left: `${(i * 8.4) % 100}%`,
  duration: `${1.1 + (i % 4) * 0.25}s`,
  delay: `${-(i * 0.37) % 2}s`,
  height: `${38 + (i % 4) * 20}px`,
}));

const LEAVES = Array.from({ length: 7 }, (_, i) => ({
  left: `${(i * 14 + 4) % 94}%`,
  duration: `${11 + (i % 4) * 2.5}s`,
  delay: `${-(i * 1.4)}s`,
  color: ['#EA580C', '#D97706', '#B45309', '#DC2626'][i % 4],
  size: 12 + (i % 3) * 5,
}));

const FIREFLIES = Array.from({ length: 8 }, (_, i) => ({
  left: `${(i * 12 + 6) % 92}%`,
  top: `${24 + ((i * 17) % 68)}%`,
  duration: `${5 + (i % 4) * 1.4}s`,
  delay: `${-(i * 0.8)}s`,
}));

const STARS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 19.3) % 100}%`,
  top: `${(i * 29.7) % 100}%`,
  size: i % 5 === 0 ? 3 : 2,
  delay: `${-(i * 0.5) % 4}s`,
}));

export function LiveCanvasSceneLayer({
  sceneId,
  blur = 0,
  dim = 28,
  atmosphereLevel = 10,
  paused = false,
  isLightTheme = false,
}: LiveCanvasSceneLayerProps) {
  const safeBlur = Math.max(0, Math.min(18, blur));
  const safeDim = Math.max(0, Math.min(82, dim));
  const atmRatio = Math.max(0.6, Math.min(1.4, atmosphereLevel / 10));

  const renderSceneArt = () => {
    switch (sceneId) {
      case 'birds-dawn':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A] via-[#7C2D12] to-[#FDBA74]/80">
            <div
              className="absolute bottom-[-12%] left-1/2 -translate-x-1/2 w-[90vw] h-[55vh] rounded-full opacity-55"
              style={{ background: 'radial-gradient(circle, rgba(254,243,199,0.72), transparent 65%)' }}
            />
            <svg className="absolute bottom-0 inset-x-0 w-full h-[30%] opacity-55" viewBox="0 0 1200 220" preserveAspectRatio="none">
              <path d="M0,220 L0,145 Q210,80 420,130 T880,115 T1200,140 L1200,220 Z" fill="#1E1B18" />
            </svg>
            {BIRD_CONFIG.map((b, i) => (
              <div
                key={i}
                className="absolute left-0"
                style={{
                  top: b.top,
                  animation: `lc-bird-glide ${b.duration} linear ${b.delay} infinite`,
                }}
              >
                <svg
                  width={34 * b.scale}
                  height={16 * b.scale}
                  viewBox="0 0 40 18"
                  style={{ animation: `lc-bird-flap 1.6s ease-in-out ${b.delay} infinite` }}
                >
                  <path
                    d="M2 12 Q11 2 20 10 Q29 2 38 12"
                    fill="none"
                    stroke="rgba(15,23,42,0.82)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            ))}
          </div>
        );

      case 'waterfall':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#042F2E] via-[#0E7490] to-[#083344]">
            <div className="absolute inset-y-0 left-[22%] right-[22%] overflow-hidden opacity-45">
              {Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={i}
                  className="absolute top-0 h-[140%] w-6 rounded-full"
                  style={{
                    left: `${i * 14.5}%`,
                    background: 'linear-gradient(180deg, transparent, rgba(207,250,254,0.55), transparent)',
                    animation: `lc-water-fall ${2.8 + (i % 4) * 0.6}s linear ${-(i * 0.4)}s infinite`,
                  }}
                />
              ))}
            </div>
            <div
              className="absolute bottom-0 inset-x-0 h-[35%]"
              style={{ background: 'radial-gradient(ellipse at 50% 100%, rgba(207,250,254,0.4), transparent 70%)' }}
            />
          </div>
        );

      case 'whispering-forest':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#052E16] via-[#14532D] to-[#0B1F13]">
            <div
              className="absolute top-0 right-1/4 w-[480px] h-[480px] rounded-full opacity-25 blur-3xl"
              style={{ background: 'radial-gradient(circle, #BEF264, transparent 70%)' }}
            />
            <svg className="absolute bottom-0 inset-x-0 w-full h-[65%]" viewBox="0 0 1200 400" preserveAspectRatio="none">
              {[80, 210, 350, 520, 710, 880, 1040, 1140].map((x, idx) => (
                <g
                  key={x}
                  style={{
                    transformOrigin: `${x}px 400px`,
                    animation: `lc-sway ${7 + (idx % 3) * 2}s ease-in-out ${-(idx * 0.7)}s infinite`,
                  }}
                >
                  <rect x={x - 6} y={140 + (idx % 3) * 30} width={12} height={260} fill="rgba(5,20,12,0.72)" />
                  <polygon
                    points={`${x},${60 + (idx % 3) * 25} ${x - 68},${240} ${x + 68},${240}`}
                    fill={idx % 2 === 0 ? 'rgba(20,83,45,0.68)' : 'rgba(6,78,59,0.62)'}
                  />
                </g>
              ))}
            </svg>
          </div>
        );

      case 'rain-glass':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B1220] via-[#172A45] to-[#0F172A] overflow-hidden">
            {RAIN_DROPS.map((d, i) => (
              <span
                key={i}
                className="absolute top-0 w-[1.5px] rounded-full bg-sky-200/45"
                style={{
                  left: d.left,
                  height: d.height,
                  animation: `lc-rain-fall ${d.duration} linear ${d.delay} infinite`,
                }}
              />
            ))}
          </div>
        );

      case 'autumn-leaves':
        return (
          <div className="absolute inset-0 bg-gradient-to-br from-[#2C1009] via-[#7C2D12] to-[#B45309]/85 overflow-hidden">
            {LEAVES.map((l, i) => (
              <div
                key={i}
                className="absolute top-0"
                style={{
                  left: l.left,
                  animation: `lc-leaf-fall ${l.duration} linear ${l.delay} infinite`,
                }}
              >
                <svg width={l.size} height={l.size} viewBox="0 0 24 24">
                  <path d="M12 2 C19 6 20 15 12 22 C4 15 5 6 12 2 Z" fill={l.color} opacity="0.82" />
                </svg>
              </div>
            ))}
          </div>
        );

      case 'firefly-meadow':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#031018] via-[#072622] to-[#1A2E05] overflow-hidden">
            {FIREFLIES.map((f, i) => (
              <span
                key={i}
                className="absolute w-2.5 h-2.5 rounded-full bg-[#D9F99D]"
                style={{
                  left: f.left,
                  top: f.top,
                  boxShadow: '0 0 14px 4px rgba(190,242,100,0.65)',
                  animation: `lc-firefly-float ${f.duration} ease-in-out ${f.delay} infinite`,
                }}
              />
            ))}
          </div>
        );

      case 'midnight-aurora':
        return (
          <div className="absolute inset-0 bg-[#050914] overflow-hidden">
            <div
              className="absolute -top-24 left-[12%] w-[55vw] h-[55vw] max-w-[680px] rounded-full opacity-55"
              style={{ background: 'radial-gradient(circle, rgba(20,184,166,0.34), transparent 68%)' }}
            />
            <div
              className="absolute -bottom-24 right-[8%] w-[50vw] h-[50vw] max-w-[620px] rounded-full opacity-50"
              style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.36), transparent 68%)' }}
            />
          </div>
        );

      case 'soft-bokeh':
        return (
          <div className="absolute inset-0 bg-gradient-to-br from-[#131036] via-[#2E1A5E] to-[#0F172A] overflow-hidden">
            {[
              { x: '18%', y: '24%', s: 220, c: 'rgba(244,114,182,0.28)', d: '12s' },
              { x: '68%', y: '18%', s: 260, c: 'rgba(96,165,250,0.28)', d: '15s' },
              { x: '45%', y: '62%', s: 290, c: 'rgba(167,139,250,0.24)', d: '18s' },
              { x: '78%', y: '68%', s: 180, c: 'rgba(251,191,36,0.2)', d: '14s' },
            ].map((b, i) => (
              <div
                key={i}
                className="absolute rounded-full blur-[40px]"
                style={{
                  left: b.x,
                  top: b.y,
                  width: b.s,
                  height: b.s,
                  background: b.c,
                  animation: `lc-bokeh-drift ${b.d} ease-in-out ${-(i * 3)}s infinite`,
                }}
              />
            ))}
          </div>
        );

      case 'starfield-drift':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#020617] via-[#0B1221] to-[#111827] overflow-hidden">
            <div className="absolute inset-[-40px]" style={{ animation: 'lc-star-drift 34s linear infinite alternate' }}>
              {STARS.map((s, i) => (
                <span
                  key={i}
                  className="absolute rounded-full bg-white animate-onenu-twinkle"
                  style={{
                    left: s.left,
                    top: s.top,
                    width: s.size,
                    height: s.size,
                    animationDelay: s.delay,
                  }}
                />
              ))}
            </div>
          </div>
        );

      case 'golden-clouds':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#1E293B] via-[#9A3412]/80 to-[#FDE68A]/75 overflow-hidden">
            {[
              { top: '18%', w: '72%', o: 0.34, d: '36s' },
              { top: '42%', w: '88%', o: 0.28, d: '44s' },
              { top: '68%', w: '64%', o: 0.38, d: '30s' },
            ].map((c, i) => (
              <div
                key={i}
                className="absolute left-0 h-28 rounded-full blur-[34px]"
                style={{
                  top: c.top,
                  width: c.w,
                  opacity: c.o,
                  background: 'linear-gradient(90deg, transparent, #FEF3C7, #FDBA74, transparent)',
                  animation: `lc-cloud-drift ${c.d} ease-in-out ${-(i * 8)}s infinite alternate`,
                }}
              />
            ))}
          </div>
        );

      case 'ocean-waves':
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-[#082F49] via-[#075985] to-[#0C4A6E] overflow-hidden">
            <svg
              className="absolute bottom-0 left-0 w-[200%] h-[42%] opacity-35"
              viewBox="0 0 1200 200"
              preserveAspectRatio="none"
              style={{ animation: 'lc-wave-slide 22s linear infinite' }}
            >
              <path
                d="M0,110 C150,40 350,170 600,110 C850,50 1050,170 1200,110 L1200,200 L0,200 Z"
                fill="#38BDF8"
              />
            </svg>
            <svg
              className="absolute bottom-0 left-0 w-[200%] h-[32%] opacity-30"
              viewBox="0 0 1200 200"
              preserveAspectRatio="none"
              style={{ animation: 'lc-wave-slide 16s linear infinite reverse' }}
            >
              <path
                d="M0,120 C200,60 400,180 600,120 C800,60 1000,180 1200,120 L1200,200 L0,200 Z"
                fill="#E0F2FE"
              />
            </svg>
          </div>
        );

      case 'frosted-mesh':
        return (
          <div
            className="absolute inset-0"
            style={{
              background: isLightTheme
                ? 'radial-gradient(at 15% 15%, rgba(59,130,246,0.18), transparent 55%), radial-gradient(at 85% 80%, rgba(14,165,233,0.16), transparent 55%), #F8FAFC'
                : 'radial-gradient(at 15% 15%, rgba(37,99,235,0.34), transparent 55%), radial-gradient(at 85% 80%, rgba(14,165,233,0.28), transparent 55%), #090E1A',
            }}
          />
        );

      case 'arch-grid':
        return (
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: isLightTheme ? '#F8FAFC' : '#0B0F17',
              backgroundImage: isLightTheme
                ? 'linear-gradient(rgba(15,23,42,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.08) 1px, transparent 1px)'
                : 'linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
        );

      case 'warm-parchment':
        return (
          <div
            className="absolute inset-0"
            style={{
              background: 'radial-gradient(circle at 25% 20%, #FFFBF5 0%, #F3ECE1 55%, #E7DDD0 100%)',
            }}
          />
        );

      case 'clean-studio':
      default:
        return (
          <div
            className="absolute inset-0"
            style={{
              background: isLightTheme
                ? 'linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 100%)'
                : 'linear-gradient(180deg, #0D111A 0%, #070A10 100%)',
            }}
          />
        );
    }
  };

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden z-0 ${paused ? 'lc-paused' : ''}`}
    >
      <div
        className="absolute inset-0 transition-[filter,opacity] duration-300"
        style={{
          filter: safeBlur > 0 ? `blur(${safeBlur}px)` : undefined,
          opacity: atmRatio,
        }}
      >
        {renderSceneArt()}
      </div>
      {safeDim > 0 && (
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            backgroundColor: sceneId === 'warm-parchment' || (isLightTheme && (sceneId === 'clean-studio' || sceneId === 'arch-grid' || sceneId === 'frosted-mesh'))
              ? `rgba(255,255,255,${safeDim / 120})`
              : `rgba(5,9,18,${safeDim / 100})`,
          }}
        />
      )}
    </div>
  );
}

interface ScenePickerPopoverProps {
  sceneId: LiveSceneId;
  blur: number;
  dim: number;
  paused: boolean;
  autoMatch: boolean;
  onSelectScene: (id: LiveSceneId) => void;
  onBlurChange: (val: number) => void;
  onDimChange: (val: number) => void;
  onTogglePause: () => void;
  onAutoMatch: () => void;
  onClose: () => void;
}

export function ScenePickerPopover({
  sceneId,
  blur,
  dim,
  paused,
  autoMatch,
  onSelectScene,
  onBlurChange,
  onDimChange,
  onTogglePause,
  onAutoMatch,
  onClose,
}: ScenePickerPopoverProps) {
  const categories: LiveSceneCategory[] = ['nature', 'atmospheric', 'minimal'];

  return (
    <div className="w-[320px] sm:w-[360px] max-h-[75vh] overflow-y-auto scroll-thin rounded-2xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-[#0E1420]/95 backdrop-blur-xl shadow-2xl p-4 text-slate-950 dark:text-slate-100 onenu-panel-enter">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
            Living Scenes
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Layered SVG/CSS motion backgrounds
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close scene picker"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2 py-3 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onAutoMatch}
          className={`h-8 px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11.5px] font-semibold border transition-colors ${
            autoMatch
              ? 'border-[#0B47A9] bg-[#0B47A9]/10 text-[#0B47A9] dark:border-[#60A5FA] dark:text-[#93C5FD]'
              : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Smart Auto-Match</span>
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          className="h-8 px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11.5px] font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          <span>{paused ? 'Resume Motion' : 'Pause Motion'}</span>
        </button>
      </div>

      {/* Blur / Dim Sliders */}
      <div className="py-3 space-y-2.5 border-b border-slate-200 dark:border-slate-800">
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <span>Background Blur</span>
            <span className="tabular-nums">{blur}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={16}
            value={blur}
            onChange={(e) => onBlurChange(Number(e.target.value))}
            className="w-full accent-[#0B47A9]"
          />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <span>Dim / Contrast Overlay</span>
            <span className="tabular-nums">{dim}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            value={dim}
            onChange={(e) => onDimChange(Number(e.target.value))}
            className="w-full accent-[#0B47A9]"
          />
        </label>
      </div>

      {/* Grouped Presets */}
      <div className="pt-3 space-y-3.5">
        {categories.map((cat) => (
          <div key={cat} className="space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {SCENE_CATEGORY_LABELS[cat]}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LIVE_CANVAS_SCENES.filter((s) => s.category === cat).map((scene) => {
                const active = scene.id === sceneId;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => onSelectScene(scene.id)}
                    className={`group flex items-center gap-2 p-1.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-[#0B47A9] bg-[#0B47A9]/10 dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 ring-1 ring-[#0B47A9]/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg shrink-0 ring-1 ring-black/15"
                      style={{ background: scene.swatch }}
                    />
                    <span className="text-[11px] font-medium leading-tight text-slate-900 dark:text-slate-100 line-clamp-2">
                      {scene.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
