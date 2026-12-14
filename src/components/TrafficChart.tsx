import { useId } from 'react';
import { TelemetrySample } from '../types/ubus';
import { formatBitrateString } from '../utils/format';

interface TrafficChartProps {
  samples: TelemetrySample[];
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  }

  let path = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    path += ` C${midX.toFixed(1)},${p0.y.toFixed(1)} ${midX.toFixed(1)},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return path;
}

export function TrafficChart({ samples }: TrafficChartProps) {
  const downGradId = useId();
  const upGradId = useId();

  const width = 640;
  const height = 200;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  if (samples.length < 2) {
    return (
      <div
        className="muted-text"
        style={{
          height: 200,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        Collecting live throughput samples…
      </div>
    );
  }

  const maxBytes = Math.max(
    125_000, // minimum 1 Mbps ceiling so idle charts stay legible
    ...samples.map((s) => Math.max(s.rxBytesPerSec, s.txBytesPerSec)),
  );
  const niceMax = maxBytes * 1.15;

  const toX = (index: number) =>
    padLeft + (index / (samples.length - 1)) * plotW;
  const toY = (bytesPerSec: number) =>
    padTop + plotH - (Math.max(0, bytesPerSec) / niceMax) * plotH;

  const downPoints = samples.map((s, i) => ({
    x: toX(i),
    y: toY(s.rxBytesPerSec),
  }));
  const upPoints = samples.map((s, i) => ({
    x: toX(i),
    y: toY(s.txBytesPerSec),
  }));

  const downLine = buildSmoothPath(downPoints);
  const upLine = buildSmoothPath(upPoints);

  const baselineY = padTop + plotH;
  const downArea = `${downLine} L${downPoints[downPoints.length - 1].x.toFixed(1)},${baselineY} L${downPoints[0].x.toFixed(1)},${baselineY} Z`;
  const upArea = `${upLine} L${upPoints[upPoints.length - 1].x.toFixed(1)},${baselineY} L${upPoints[0].x.toFixed(1)},${baselineY} Z`;

  const yTicks = [0, 0.33, 0.66, 1];
  const xTickIndices = [
    0,
    Math.floor((samples.length - 1) * 0.33),
    Math.floor((samples.length - 1) * 0.66),
    samples.length - 1,
  ].filter((v, idx, arr) => arr.indexOf(v) === idx);

  return (
    <svg
      className="traffic-chart-svg"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Live internet download and upload traffic"
    >
      <defs>
        <linearGradient id={downGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
        </linearGradient>
        <linearGradient id={upGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--live)" stopOpacity="0.2" />
          <stop offset="100%" stopColor="var(--live)" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {yTicks.map((ratio) => {
        const y = padTop + plotH - ratio * plotH;
        const label =
          ratio === 0 ? '0 bps' : formatBitrateString(niceMax * ratio);
        return (
          <g key={ratio}>
            <line
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              className="chart-grid-line"
            />
            <text
              x={padLeft - 8}
              y={y + 3.5}
              textAnchor="end"
              className="chart-axis-text"
            >
              {label}
            </text>
          </g>
        );
      })}

      <path d={downArea} fill={`url(#${downGradId})`} />
      <path d={upArea} fill={`url(#${upGradId})`} />
      <path
        d={downLine}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d={upLine}
        fill="none"
        stroke="var(--live)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {xTickIndices.map((idx) => {
        const sample = samples[idx];
        if (!sample) return null;
        const x = toX(idx);
        const label = new Date(sample.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        return (
          <text
            key={idx}
            x={x}
            y={height - 6}
            textAnchor={
              idx === 0
                ? 'start'
                : idx === samples.length - 1
                  ? 'end'
                  : 'middle'
            }
            className="chart-axis-text"
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
}
