import { useState } from "react";
import type { ProjectionYearRow } from "@rimbun/finance-core";
import { formatCompactRm, formatRm } from "../lib/format";

interface StackedAreaChartProps {
  rows: ProjectionYearRow[];
}

export function StackedAreaChart({ rows }: StackedAreaChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (rows.length === 0) return null;

  const width = 640;
  const height = 240;
  const pad = { top: 18, right: 16, bottom: 28, left: 58 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1,
    ...rows.map((r) => r.cumulativeContributionRm + r.cumulativeDividendRm),
  );

  const xAt = (i: number) =>
    rows.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (rows.length - 1)) * plotW;
  const yAt = (val: number) => pad.top + plotH - (val / maxVal) * plotH;

  const contribTop = rows.map((r, i) => `${xAt(i).toFixed(1)},${yAt(r.cumulativeContributionRm).toFixed(1)}`);
  const totalTop = rows.map(
    (r, i) =>
      `${xAt(i).toFixed(1)},${yAt(r.cumulativeContributionRm + r.cumulativeDividendRm).toFixed(1)}`,
  );

  const baselineRight = `${xAt(rows.length - 1).toFixed(1)},${(pad.top + plotH).toFixed(1)}`;
  const baselineLeft = `${xAt(0).toFixed(1)},${(pad.top + plotH).toFixed(1)}`;

  const contribArea = `M ${baselineLeft} L ${contribTop.join(" L ")} L ${baselineRight} Z`;
  const divArea = `M ${contribTop.join(" L ")} L ${[...totalTop].reverse().join(" L ")} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const activeIdx = hoverIdx !== null ? Math.min(rows.length - 1, Math.max(0, hoverIdx)) : null;
  const activeRow = activeIdx !== null ? rows[activeIdx] : null;

  const handleScrub = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width - pad.left;
    const ratio = Math.max(0, Math.min(1, relX / plotW));
    setHoverIdx(Math.round(ratio * (rows.length - 1)));
  };

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        style={{ touchAction: "pan-y" }}
        role="img"
        aria-label="Graf unjuran modal dicarum dan dividen terkumpul"
        onPointerDown={handleScrub}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || e.buttons > 0) handleScrub(e);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setHoverIdx(null);
        }}
        onPointerCancel={() => setHoverIdx(null)}
      >
        {yTicks.map((t) => {
          const val = maxVal * t;
          const y = yAt(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border-hairline)"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="var(--text-secondary)"
                className="tabular-nums"
              >
                {formatCompactRm(val)}
              </text>
            </g>
          );
        })}

        {/* Modal Dicarum (bottom area) */}
        <path d={contribArea} fill="var(--accent-primary)" fillOpacity="0.28" />
        <path
          d={`M ${contribTop.join(" L ")}`}
          fill="none"
          stroke="var(--accent-text)"
          strokeWidth="1.75"
        />

        {/* Dividen Terkumpul (top stacked area) */}
        <path d={divArea} fill="var(--semantic-positive)" fillOpacity="0.34" />
        <path
          d={`M ${totalTop.join(" L ")}`}
          fill="none"
          stroke="var(--semantic-positive)"
          strokeWidth="2"
        />

        {/* X axis labels */}
        {[0, Math.floor((rows.length - 1) / 2), rows.length - 1]
          .filter((v, i, a) => a.indexOf(v) === i)
          .map((idx) => (
            <text
              key={idx}
              x={xAt(idx)}
              y={height - 8}
              textAnchor={idx === 0 ? "start" : idx === rows.length - 1 ? "end" : "middle"}
              fontSize="10"
              fill="var(--text-secondary)"
              className="tabular-nums"
            >
              T{rows[idx].year}
            </text>
          ))}

        {activeIdx !== null && activeRow && (
          <g>
            <line
              x1={xAt(activeIdx)}
              x2={xAt(activeIdx)}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="var(--text-secondary)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <circle
              cx={xAt(activeIdx)}
              cy={yAt(activeRow.cumulativeContributionRm + activeRow.cumulativeDividendRm)}
              r="4"
              fill="var(--semantic-positive)"
            />
            <circle
              cx={xAt(activeIdx)}
              cy={yAt(activeRow.cumulativeContributionRm)}
              r="3.5"
              fill="var(--accent-text)"
            />
          </g>
        )}
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "var(--accent-text)" }} />
            Modal Dicarum
          </span>
          <span className="flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "var(--semantic-positive)" }} />
            Dividen Terkumpul
          </span>
        </div>
        {activeRow && (
          <div className="tabular-nums" style={{ color: "var(--text-primary)" }}>
            Tahun {activeRow.year}:{" "}
            <span style={{ color: "var(--accent-text)" }}>{formatRm(activeRow.cumulativeContributionRm, 0)}</span>
            {" + "}
            <span style={{ color: "var(--semantic-positive)" }}>{formatRm(activeRow.cumulativeDividendRm, 0)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
