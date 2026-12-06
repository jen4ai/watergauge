import type { SeriesPoint } from '../types/liquidity';

interface SparklineProps {
  points: SeriesPoint[];
  color: string;
  height?: number;
}

export function Sparkline({ points, color, height = 34 }: SparklineProps) {
  if (points.length < 2) {
    return <div style={{ height }} className="w-full rounded-[2px] bg-mist/60" />;
  }

  const width = 100;
  const padX = 2;
  const padY = 3;
  const values = points.map((p) => p[1]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * (width - padX * 2);
    const y = height - padY - ((v - min) / span) * (height - padY * 2);
    return [x, y] as const;
  });

  const pointStr = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lastX, lastY] = coords[coords.length - 1];
  const areaCoords = `${padX},${height - padY} ${pointStr} ${width - padX},${height - padY}`;

  return (
    <div className="relative w-full" style={{ height }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full"
        preserveAspectRatio="none"
      >
        <polygon points={areaCoords} fill={color} fillOpacity={0.09} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          points={pointStr}
        />
      </svg>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          left: `${lastX}%`,
          top: `${(lastY / height) * 100}%`,
          backgroundColor: color,
        }}
      />
    </div>
  );
}
