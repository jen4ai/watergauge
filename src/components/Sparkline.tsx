import type { SeriesPoint } from '../types/liquidity';

interface SparklineProps {
  points: SeriesPoint[];
  color: string;
  height?: number;
}

export function Sparkline({ points, color, height = 34 }: SparklineProps) {
  if (points.length < 2) {
    return <div style={{ height }} className="w-full rounded bg-slate-50" />;
  }

  const width = 120;
  const pad = 2;
  const values = points.map((p) => p[1]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastX = coords[coords.length - 1].split(',')[0];
  const lastY = coords[coords.length - 1].split(',')[1];
  const areaCoords = `${pad},${height - pad} ${coords.join(' ')} ${width - pad},${height - pad}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <polygon points={areaCoords} fill={color} fillOpacity={0.09} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      <circle cx={lastX} cy={lastY} r={2.3} fill={color} />
    </svg>
  );
}
