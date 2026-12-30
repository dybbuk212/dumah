"use client";

import { useId, useState } from "react";
import type { DailyMetric } from "@/lib/types";
import { formatCompact, formatNumber } from "@/components/ui";

type Point = { x: number; y: number };

function smoothPath(points: Point[]) {
  if (!points.length) return "";
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    const previous = points[index - 1];
    const controlX = (previous.x + point.x) / 2;
    return `${path} C ${controlX.toFixed(1)},${previous.y.toFixed(1)} ${controlX.toFixed(1)},${point.y.toFixed(1)} ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }, "");
}

const SERIES_COLORS = { opens: "#8fb996", clicks: "#c9a86a", delivered: "#8fb996" };

export function SentByDayChart({
  metrics,
  label,
  field = "delivered",
  noun = "delivered",
}: {
  metrics: DailyMetric[];
  label: string;
  field?: "delivered" | "opens" | "contacts" | "unsubscribes";
  noun?: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState<number | null>(null);
  const width = 880;
  const height = 220;
  const left = 40;
  const right = 10;
  const top = 14;
  const bottom = 30;
  const values = metrics.map((metric) => metric[field]);
  const maxValue = Math.max(...values, 1);
  const step = 10 ** Math.floor(Math.log10(maxValue));
  const roundedMax = Math.ceil(maxValue / step) * step;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const points = values.map((value, index) => ({
    x: left + (index / Math.max(values.length - 1, 1)) * plotWidth,
    y: top + plotHeight - (value / roundedMax) * plotHeight,
  }));
  const line = smoothPath(points);
  const labelEvery = Math.max(1, Math.floor(metrics.length / 7));

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        role="img"
        aria-label={label}
        onMouseLeave={() => setHovered(null)}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const relativeX = ((event.clientX - rect.left) / rect.width) * width;
          const index = Math.round(((relativeX - left) / plotWidth) * (metrics.length - 1));
          setHovered(Math.max(0, Math.min(metrics.length - 1, index)));
        }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES_COLORS.delivered} stopOpacity="0.22" />
            <stop offset="100%" stopColor={SERIES_COLORS.delivered} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = top + plotHeight * fraction;
          return (
            <g key={fraction}>
              <line x1={left} x2={width - right} y1={y} y2={y} stroke="#232323" strokeDasharray="3 5" />
              <text x={left - 8} y={y + 3.5} textAnchor="end" className="axis-label">
                {formatCompact(roundedMax * (1 - fraction))}
              </text>
            </g>
          );
        })}
        {points.length > 0 && (
          <path d={`${line} L ${points[points.length - 1].x},${top + plotHeight} L ${points[0].x},${top + plotHeight} Z`} fill={`url(#${gradientId})`} />
        )}
        <path d={line} fill="none" stroke={SERIES_COLORS.delivered} strokeWidth={2.4} strokeLinecap="round" />
        {points.length === 1 && <circle cx={points[0].x} cy={points[0].y} r="4" fill={SERIES_COLORS.delivered} />}
        {hovered !== null && points[hovered] && (
          <>
            <line x1={points[hovered].x} x2={points[hovered].x} y1={top} y2={top + plotHeight} stroke="#3a3a3a" strokeDasharray="3 4" />
            <circle cx={points[hovered].x} cy={points[hovered].y} r="4.5" fill="#161616" stroke={SERIES_COLORS.delivered} strokeWidth="2" />
          </>
        )}
        {metrics.map((metric, index) =>
          index % labelEvery === 0 || index === metrics.length - 1 ? (
            <text key={metric.day} x={points[index].x} y={height - 6} textAnchor="middle" className="axis-label">
              {new Date(`${metric.day}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </text>
          ) : null,
        )}
      </svg>
      <div className="chart-legend" style={{ padding: "8px 2px 0" }}>
        <span>
          <i style={{ background: SERIES_COLORS.delivered }} />
          {hovered !== null && metrics[hovered]
            ? `${formatNumber(values[hovered])} ${noun}`
            : "Hover to inspect a day"}
        </span>
      </div>
    </div>
  );
}

export function Sparkline({ values, color = "#8fb996" }: { values: number[]; color?: string }) {
  const width = 110;
  const height = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((value, index) => ({
    x: (index / Math.max(values.length - 1, 1)) * width,
    y: height - 3 - ((value - min) / (max - min || 1)) * (height - 7),
  }));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" style={{ overflow: "visible" }}>
      <path d={smoothPath(points)} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}
