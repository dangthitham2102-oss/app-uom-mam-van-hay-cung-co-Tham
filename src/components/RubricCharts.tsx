import { useRef, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import type { BrainstormBranch } from '../types/lavie';

export interface RubricMetricPoint {
  label: string;
  shortLabel: string;
  studentValue: number;
  classValue?: number;
}

/**
 * Interactive 5-Axis SVG Radar Chart comparing a student's Rubric scores vs. Class Average.
 */
export function RubricRadarChart({
  metrics,
  studentLegend = 'Học sinh đang chọn',
  classLegend = 'Trung bình lớp',
}: {
  metrics: RubricMetricPoint[];
  studentLegend?: string;
  classLegend?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 92;
  const count = metrics.length || 5;

  const angleFor = (idx: number) => (Math.PI * 2 * idx) / count - Math.PI / 2;
  const pointFor = (idx: number, score: number) => {
    const clamped = Math.min(10, Math.max(0, score));
    const r = (clamped / 10) * radius;
    const angle = angleFor(idx);
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const toPolygon = (values: number[]) =>
    values
      .map((val, idx) => {
        const pt = pointFor(idx, val);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const hasClassData = metrics.some((m) => m.classValue != null);
  const rings = [2, 4, 6, 8, 10];

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[290px] h-auto select-none"
        role="img"
        aria-label="Biểu đồ Radar 5 tiêu chí năng lực Ngữ văn"
      >
        {/* Concentric grid rings */}
        {rings.map((ring) => (
          <polygon
            key={ring}
            points={toPolygon(Array(count).fill(ring))}
            fill={ring === 10 ? '#F8FAFC' : 'none'}
            stroke="#E2E8F0"
            strokeWidth={ring === 10 ? 1.2 : 0.8}
          />
        ))}

        {/* Axis lines */}
        {metrics.map((m, idx) => {
          const outer = pointFor(idx, 10);
          return (
            <line
              key={m.label}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="#CBD5E1"
              strokeWidth="0.9"
            />
          );
        })}

        {/* Class average polygon */}
        {hasClassData && (
          <polygon
            points={toPolygon(metrics.map((m) => m.classValue ?? 0))}
            fill="rgba(148, 163, 184, 0.22)"
            stroke="#64748B"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        )}

        {/* Student score polygon */}
        <polygon
          points={toPolygon(metrics.map((m) => m.studentValue))}
          fill="rgba(29, 78, 216, 0.20)"
          stroke="#1D4ED8"
          strokeWidth="2.2"
        />

        {/* Interactive nodes & axis labels */}
        {metrics.map((m, idx) => {
          const pt = pointFor(idx, m.studentValue);
          const labelPt = pointFor(idx, 12.1);
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={m.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 5.5 : 3.8}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="10.5"
                fontWeight={isHovered ? '700' : '600'}
                fill={isHovered ? '#1D4ED8' : '#334155'}
              >
                {m.shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend & hover detail */}
      <div className="w-full mt-2 space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8]" />
            {studentLegend}
          </span>
          {hasClassData && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              {classLegend}
            </span>
          )}
        </div>

        {hoveredIdx !== null && metrics[hoveredIdx] && (
          <div className="text-center text-xs bg-blue-50 border border-blue-200 rounded-lg py-1.5 px-3 text-slate-800">
            <strong>{metrics[hoveredIdx].label}:</strong>{' '}
            <span className="font-mono font-semibold text-[#1D4ED8]">
              {metrics[hoveredIdx].studentValue.toFixed(1)}/10
            </span>
            {metrics[hoveredIdx].classValue != null && (
              <span className="text-slate-500">
                {' '}
                (TB lớp: {metrics[hoveredIdx].classValue!.toFixed(1)})
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Interactive SVG Score Progression Line/Area Chart over submitted essays.
 */
export function ScoreProgressChart({
  points,
}: {
  points: Array<{ label: string; score: number; date: string }>;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <p className="text-xs text-slate-500 py-6 text-center">
        Chưa có đủ dữ liệu bài viết để vẽ biểu đồ tiến bộ.
      </p>
    );
  }

  const width = 460;
  const height = 175;
  const padL = 32;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padL + plotW / 2
        : padL + (idx / (points.length - 1)) * plotW;
    const clamped = Math.min(10, Math.max(0, p.score));
    const y = padT + plotH - (clamped / 10) * plotH;
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label="Biểu đồ tiến bộ điểm số qua các bài viết"
      >
        {[0, 5, 8, 10].map((tick) => {
          const y = padT + plotH - (tick / 10) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={tick === 8 ? '3 3' : undefined}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5"
                fill="#64748B"
                className="font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {coords.length > 1 && (
          <>
            <path d={areaPath} fill="rgba(29, 78, 216, 0.10)" />
            <path d={linePath} fill="none" stroke="#1D4ED8" strokeWidth="2.4" />
          </>
        )}

        {coords.map((c, idx) => (
          <g
            key={`${c.date}-${idx}`}
            onMouseEnter={() => setHovered(idx)}
            onMouseLeave={() => setHovered(null)}
            className="cursor-pointer"
          >
            <circle
              cx={c.x}
              cy={c.y}
              r={hovered === idx ? 5.5 : 4}
              fill="#1D4ED8"
              stroke="#FFFFFF"
              strokeWidth="1.8"
            />
            <text
              x={c.x}
              y={c.y - 9}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#0F172A"
              className="font-mono"
            >
              {c.score.toFixed(1)}
            </text>
            <text
              x={c.x}
              y={height - 10}
              textAnchor="middle"
              fontSize="9.5"
              fill="#64748B"
            >
              Bài {idx + 1}
            </text>
          </g>
        ))}
      </svg>

      {hovered !== null && coords[hovered] && (
        <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5">
          <strong>{coords[hovered].label}</strong> ({coords[hovered].date}):{' '}
          <span className="font-mono font-semibold text-[#1D4ED8]">
            {coords[hovered].score.toFixed(1)} / 10
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * Interactive SVG Mindmap Tree for StudentStudio with click-to-insert & SVG download.
 */
export function InteractiveMindmapSvg({
  rootTitle,
  branches,
  onInsertIdea,
}: {
  rootTitle: string;
  branches: BrainstormBranch[];
  onInsertIdea?: (text: string) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedBranchIdx, setSelectedBranchIdx] = useState<number>(0);

  const branchColors = ['#1D4ED8', '#059669', '#D97706', '#7C3AED', '#0284C7'];
  const visibleBranches = branches.slice(0, 5);
  const svgWidth = 560;
  const rowHeight = 76;
  const svgHeight = Math.max(240, visibleBranches.length * rowHeight + 36);
  const rootX = 95;
  const rootY = svgHeight / 2;

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'so-do-tu-duy-co-tham.svg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeBranch = visibleBranches[selectedBranchIdx] || visibleBranches[0];

  return (
    <div className="space-y-3">
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700">
            Sơ đồ tư duy trực quan (bấm vào từng nhánh để xem chi tiết &amp; chèn ý)
          </span>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Tải sơ đồ (.svg)
          </button>
        </div>

        <div className="overflow-x-auto">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[440px] h-auto bg-white rounded-md border border-slate-100"
            role="img"
            aria-label={`Sơ đồ tư duy cho đề bài ${rootTitle}`}
          >
            {/* Curved connectors */}
            {visibleBranches.map((b, idx) => {
              const targetY = 36 + idx * rowHeight + 20;
              const targetX = 240;
              const color = branchColors[idx % branchColors.length];
              const isSelected = selectedBranchIdx === idx;
              return (
                <path
                  key={`edge-${idx}`}
                  d={`M ${rootX + 72} ${rootY} C ${rootX + 125} ${rootY}, ${targetX - 55} ${targetY}, ${targetX} ${targetY}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={isSelected ? 2.6 : 1.6}
                  opacity={isSelected ? 1 : 0.65}
                />
              );
            })}

            {/* Root node */}
            <g>
              <rect
                x={14}
                y={rootY - 30}
                width={154}
                height={60}
                rx={12}
                fill="#0F172A"
              />
              <text
                x={91}
                y={rootY - 4}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#FFFFFF"
              >
                {rootTitle.length > 22 ? `${rootTitle.slice(0, 22)}...` : rootTitle}
              </text>
              <text
                x={91}
                y={rootY + 14}
                textAnchor="middle"
                fontSize="9"
                fill="#93C5FD"
              >
                Trọng tâm đề bài
              </text>
            </g>

            {/* Branch nodes */}
            {visibleBranches.map((b, idx) => {
              const y = 36 + idx * rowHeight;
              const color = branchColors[idx % branchColors.length];
              const isSelected = selectedBranchIdx === idx;
              const label = b.title.length > 36 ? `${b.title.slice(0, 36)}...` : b.title;
              const subPreview = (b.subPoints[0] || '').slice(0, 44);
              return (
                <g
                  key={`node-${idx}`}
                  onClick={() => setSelectedBranchIdx(idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={240}
                    y={y}
                    width={305}
                    height={52}
                    rx={10}
                    fill={isSelected ? '#EFF6FF' : '#F8FAFC'}
                    stroke={color}
                    strokeWidth={isSelected ? 2 : 1.1}
                  />
                  <circle cx={256} cy={y + 26} r={5} fill={color} />
                  <text
                    x={268}
                    y={y + 21}
                    fontSize="11"
                    fontWeight="700"
                    fill="#0F172A"
                  >
                    {label}
                  </text>
                  <text
                    x={268}
                    y={y + 39}
                    fontSize="9.5"
                    fill="#475569"
                  >
                    {subPreview}
                    {(b.subPoints[0] || '').length > 44 ? '...' : ''}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Selected branch interactive detail */}
      {activeBranch && (
        <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-sans text-sm font-semibold text-slate-900">
              {selectedBranchIdx + 1}. {activeBranch.title}
            </h4>
            {onInsertIdea && (
              <button
                type="button"
                onClick={() =>
                  onInsertIdea(
                    `\n[${activeBranch.title}]: ${activeBranch.subPoints.join('; ')}. `
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Chèn dàn ý nhánh này vào bài
              </button>
            )}
          </div>
          <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
            {activeBranch.subPoints.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
          <p className="text-xs text-[#1E3A8A] italic pt-1">
            Câu hỏi gợi mở: {activeBranch.guidingQuestion}
          </p>
        </div>
      )}
    </div>
  );
}
