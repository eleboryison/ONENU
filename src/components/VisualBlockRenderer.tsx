import React, { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import type { VisualBlockData, VisualDiagramEdge } from '../types/chat';

interface VisualBlockRendererProps {
  visual: VisualBlockData;
  primaryColor?: string;
  accentColor?: string;
  compact?: boolean;
}

const CHART_COLORS = ['#0F52BA', '#0D9488', '#D97706', '#6366F1', '#BE123C', '#0284C7'];

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'onenu-visual'
  );
}

export function VisualBlockRenderer({
  visual,
  primaryColor = '#0F52BA',
  accentColor = '#0D9488',
  compact = false,
}: VisualBlockRendererProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredTip, setHoveredTip] = useState<string | null>(null);

  const palette = useMemo(
    () => [primaryColor, accentColor, ...CHART_COLORS.slice(2)],
    [primaryColor, accentColor]
  );

  const handleDownloadSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(visual.title)}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const handleDownloadPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1400;
      canvas.height = 760;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${slugify(visual.title)}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1200);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const renderSvgBody = () => {
    if (visual.kind === 'bar' && visual.labels?.length && visual.series?.length) {
      const labels = visual.labels;
      const series = visual.series;
      const allVals = series.flatMap((s) => s.values);
      const maxVal = Math.max(1, ...allVals);
      const chartLeft = 64;
      const chartRight = 668;
      const chartTop = 44;
      const chartBottom = 278;
      const chartW = chartRight - chartLeft;
      const chartH = chartBottom - chartTop;
      const groupW = chartW / labels.length;
      const barW = Math.min(34, (groupW * 0.72) / series.length);

      return (
        <>
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = chartBottom - frac * chartH;
            const tick = Math.round(maxVal * frac);
            return (
              <g key={frac}>
                <line x1={chartLeft} y1={y} x2={chartRight} y2={y} stroke="#CBD5E1" strokeOpacity="0.45" strokeDasharray="3 3" />
                <text x={chartLeft - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748B">
                  {tick}{visual.unit ? visual.unit : ''}
                </text>
              </g>
            );
          })}
          {labels.map((lbl, li) => {
            const gx = chartLeft + li * groupW + groupW / 2;
            const totalBarsW = series.length * barW + (series.length - 1) * 4;
            const startX = gx - totalBarsW / 2;
            return (
              <g key={`${lbl}-${li}`}>
                {series.map((s, si) => {
                  const val = s.values[li] ?? 0;
                  const h = Math.max(2, (val / maxVal) * chartH);
                  const bx = startX + si * (barW + 4);
                  const by = chartBottom - h;
                  const color = palette[si % palette.length];
                  return (
                    <g
                      key={s.name}
                      onMouseEnter={() => setHoveredTip(`${lbl} · ${s.name}: ${val}${visual.unit || ''}`)}
                      onMouseLeave={() => setHoveredTip(null)}
                      className="cursor-pointer"
                    >
                      <rect x={bx} y={by} width={barW} height={h} rx="5" fill={color} />
                      <text x={bx + barW / 2} y={by - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill={color}>
                        {val}
                      </text>
                    </g>
                  );
                })}
                <text x={gx} y={chartBottom + 20} textAnchor="middle" fontSize="11" fill="#475569">
                  {lbl.slice(0, 14)}
                </text>
              </g>
            );
          })}
        </>
      );
    }

    if (visual.kind === 'line' && visual.labels?.length && visual.series?.length) {
      const labels = visual.labels;
      const series = visual.series;
      const allVals = series.flatMap((s) => s.values);
      const maxVal = Math.max(1, ...allVals);
      const chartLeft = 64;
      const chartRight = 668;
      const chartTop = 44;
      const chartBottom = 278;
      const chartW = chartRight - chartLeft;
      const chartH = chartBottom - chartTop;
      const stepX = labels.length > 1 ? chartW / (labels.length - 1) : 0;

      return (
        <>
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = chartBottom - frac * chartH;
            return (
              <g key={frac}>
                <line x1={chartLeft} y1={y} x2={chartRight} y2={y} stroke="#CBD5E1" strokeOpacity="0.45" strokeDasharray="3 3" />
                <text x={chartLeft - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748B">
                  {Math.round(maxVal * frac)}{visual.unit || ''}
                </text>
              </g>
            );
          })}
          {labels.map((lbl, li) => (
            <text
              key={`${lbl}-${li}`}
              x={labels.length > 1 ? chartLeft + li * stepX : chartLeft + chartW / 2}
              y={chartBottom + 22}
              textAnchor="middle"
              fontSize="11"
              fill="#475569"
            >
              {lbl.slice(0, 12)}
            </text>
          ))}
          {series.map((s, si) => {
            const color = palette[si % palette.length];
            const pts = labels.map((_, li) => {
              const val = s.values[li] ?? 0;
              const x = labels.length > 1 ? chartLeft + li * stepX : chartLeft + chartW / 2;
              const y = chartBottom - (val / maxVal) * chartH;
              return { x, y, val, label: labels[li] };
            });
            const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
            return (
              <g key={s.name}>
                <path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                {pts.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r="5.5"
                    fill="#FFFFFF"
                    stroke={color}
                    strokeWidth="2.5"
                    onMouseEnter={() => setHoveredTip(`${p.label} · ${s.name}: ${p.val}${visual.unit || ''}`)}
                    onMouseLeave={() => setHoveredTip(null)}
                    className="cursor-pointer"
                  />
                ))}
              </g>
            );
          })}
        </>
      );
    }

    if (visual.kind === 'pie' && visual.labels?.length && visual.series?.length) {
      const vals = visual.labels.map((_, idx) => Math.max(0, visual.series![0].values[idx] ?? 0));
      const total = vals.reduce((acc, v) => acc + v, 0) || 1;
      const cx = 210;
      const cy = 175;
      const r = 112;
      let startAngle = -Math.PI / 2;

      return (
        <>
          {visual.labels.map((lbl, idx) => {
            const val = vals[idx];
            const frac = val / total;
            const endAngle = startAngle + frac * Math.PI * 2;
            const x1 = cx + r * Math.cos(startAngle);
            const y1 = cy + r * Math.sin(startAngle);
            const x2 = cx + r * Math.cos(endAngle);
            const y2 = cy + r * Math.sin(endAngle);
            const largeArc = frac > 0.5 ? 1 : 0;
            const d =
              frac >= 0.999
                ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
                : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
            const color = palette[idx % palette.length];
            const ly = 72 + idx * 28;
            startAngle = endAngle;
            return (
              <g
                key={`${lbl}-${idx}`}
                onMouseEnter={() =>
                  setHoveredTip(`${lbl}: ${val}${visual.unit || ''} (${Math.round(frac * 100)}%)`)
                }
                onMouseLeave={() => setHoveredTip(null)}
                className="cursor-pointer"
              >
                <path d={d} fill={color} stroke="#FFFFFF" strokeWidth="2" />
                <rect x="370" y={ly - 10} width="14" height="14" rx="4" fill={color} />
                <text x="394" y={ly + 1} fontSize="12.5" fontWeight="500" fill="#1E293B">
                  {lbl.slice(0, 22)} · {Math.round(frac * 100)}%
                </text>
              </g>
            );
          })}
        </>
      );
    }

    if (visual.kind === 'timeline' && visual.nodes?.length) {
      const nodes = visual.nodes.slice(0, 6);
      const step = nodes.length > 1 ? 560 / (nodes.length - 1) : 0;
      const lineY = 170;
      return (
        <>
          <line x1="80" y1={lineY} x2="640" y2={lineY} stroke={primaryColor} strokeWidth="3" strokeOpacity="0.35" />
          {nodes.map((node, idx) => {
            const x = nodes.length > 1 ? 80 + idx * step : 360;
            const above = idx % 2 === 0;
            const boxY = above ? 52 : 206;
            const color = idx % 2 === 0 ? primaryColor : accentColor;
            return (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredTip(`${node.label}${node.detail ? `: ${node.detail}` : ''}`)}
                onMouseLeave={() => setHoveredTip(null)}
                className="cursor-pointer"
              >
                <line x1={x} y1={lineY} x2={x} y2={above ? boxY + 86 : boxY} stroke={color} strokeWidth="2" />
                <circle cx={x} cy={lineY} r="9" fill="#FFFFFF" stroke={color} strokeWidth="3" />
                <rect x={x - 74} y={boxY} width="148" height="86" rx="12" fill="#F8FAFC" stroke={color} strokeWidth="1.5" />
                <text x={x} y={boxY + 26} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0F172A">
                  {node.label.slice(0, 19)}
                </text>
                {node.detail && (
                  <text x={x} y={boxY + 48} textAnchor="middle" fontSize="10.5" fill="#475569">
                    {node.detail.slice(0, 24)}
                  </text>
                )}
              </g>
            );
          })}
        </>
      );
    }

    if (visual.kind === 'mindmap' && visual.nodes?.length) {
      const center = visual.nodes[0];
      const branches = visual.nodes.slice(1, 7);
      const cx = 360;
      const cy = 175;
      return (
        <>
          {branches.map((node, idx) => {
            const angle = (idx / Math.max(1, branches.length)) * Math.PI * 2 - Math.PI / 2;
            const bx = cx + Math.cos(angle) * 215;
            const by = cy + Math.sin(angle) * 112;
            const color = palette[(idx + 1) % palette.length];
            return (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredTip(`${node.label}${node.detail ? ` — ${node.detail}` : ''}`)}
                onMouseLeave={() => setHoveredTip(null)}
                className="cursor-pointer"
              >
                <path
                  d={`M ${cx} ${cy} Q ${(cx + bx) / 2} ${cy} ${bx} ${by}`}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.5"
                  strokeOpacity="0.65"
                />
                <rect x={bx - 76} y={by - 24} width="152" height="48" rx="12" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
                <text x={bx} y={by + 4} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#0F172A">
                  {node.label.slice(0, 21)}
                </text>
              </g>
            );
          })}
          <rect x={cx - 88} y={cy - 30} width="176" height="60" rx="16" fill={primaryColor} />
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#FFFFFF">
            {center.label.slice(0, 22)}
          </text>
        </>
      );
    }

    // Default: Flowchart (supports multi-row clean left-to-right flow)
    const nodes = (visual.nodes || []).slice(0, 8);
    const cols = Math.min(4, Math.max(1, nodes.length));
    const cellW = 640 / cols;
    const nodePositions = new Map<string, { x: number; y: number }>();
    nodes.forEach((n, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const x = 40 + col * cellW + cellW / 2;
      const y = nodes.length > 4 ? (row === 0 ? 96 : 240) : 170;
      nodePositions.set(n.id, { x, y });
    });

    const edges: VisualDiagramEdge[] =
      visual.edges && visual.edges.length > 0
        ? visual.edges
        : nodes.slice(0, -1).map((n, idx) => ({ from: n.id, to: nodes[idx + 1].id }));

    return (
      <>
        <defs>
          <marker id="onenu-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill={primaryColor} />
          </marker>
        </defs>
        {edges.map((edge, idx) => {
          const a = nodePositions.get(edge.from);
          const b = nodePositions.get(edge.to);
          if (!a || !b) return null;
          return (
            <g key={`${edge.from}-${edge.to}-${idx}`}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={primaryColor}
                strokeWidth="2.2"
                strokeOpacity="0.65"
                markerEnd="url(#onenu-arrow)"
              />
              {edge.label && (
                <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 8} textAnchor="middle" fontSize="10" fill="#64748B">
                  {edge.label.slice(0, 18)}
                </text>
              )}
            </g>
          );
        })}
        {nodes.map((node, idx) => {
          const pos = nodePositions.get(node.id)!;
          const color = idx % 2 === 0 ? primaryColor : accentColor;
          return (
            <g
              key={node.id}
              onMouseEnter={() => setHoveredTip(`${node.label}${node.detail ? `: ${node.detail}` : ''}`)}
              onMouseLeave={() => setHoveredTip(null)}
              className="cursor-pointer"
            >
              <rect x={pos.x - 70} y={pos.y - 32} width="140" height="64" rx="12" fill="#FFFFFF" stroke={color} strokeWidth="2" />
              <text x={pos.x} y={pos.y - (node.detail ? 4 : -4)} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#0F172A">
                {node.label.slice(0, 19)}
              </text>
              {node.detail && (
                <text x={pos.x} y={pos.y + 15} textAnchor="middle" fontSize="9.8" fill="#64748B">
                  {node.detail.slice(0, 22)}
                </text>
              )}
            </g>
          );
        })}
      </>
    );
  };

  return (
    <div
      className={`my-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] overflow-hidden ${
        compact ? '' : 'shadow-sm'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#131922]">
        <div className="min-w-0">
          <h4 className="font-display text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 truncate">
            {visual.title}
          </h4>
          {(hoveredTip || visual.subtitle) && (
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
              {hoveredTip || visual.subtitle}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleDownloadSvg}
            title="Download crisp SVG"
            className="min-h-[28px] px-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            title="Download PNG image"
            className="min-h-[28px] px-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141B] text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ImageIcon className="w-3 h-3" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      <div className="p-3 bg-white">
        <svg
          ref={svgRef}
          viewBox="0 0 720 340"
          className="w-full h-auto block"
          role="img"
          aria-label={visual.title}
        >
          <rect x="0" y="0" width="720" height="340" fill="#FFFFFF" />
          {renderSvgBody()}
        </svg>
      </div>
    </div>
  );
}
