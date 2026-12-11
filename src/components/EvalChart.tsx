import type { PlyAnalysis } from '../types/chess';
import { CLASSIFICATION_META, scoreToWinPercent } from '../engine/moveClassifier';

interface EvalChartProps {
  plies: PlyAnalysis[];
  activePly: number; // 0 = start position, 1..N = after ply
  onSelectPly: (ply: number) => void;
}

export function EvalChart({ plies, activePly, onSelectPly }: EvalChartProps) {
  if (plies.length === 0) return null;

  const width = 400;
  const height = 92;
  const points: { ply: number; x: number; y: number; color?: string }[] = [];

  const total = plies.length;
  // Ply 0 = initial balanced eval
  points.push({ ply: 0, x: 0, y: height / 2 });

  for (let i = 0; i < total; i++) {
    const p = plies[i];
    const winPct = scoreToWinPercent(p.evalAfter);
    const x = ((i + 1) / total) * width;
    const y = height - (winPct / 100) * height;
    const showDot =
      p.classification === 'blunder' ||
      p.classification === 'mistake' ||
      p.classification === 'miss' ||
      p.classification === 'brilliant' ||
      p.classification === 'great';
    points.push({
      ply: i + 1,
      x,
      y,
      color: showDot ? CLASSIFICATION_META[p.classification].colorHex : undefined,
    });
  }

  const linePath = points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const activePoint = points[Math.min(activePly, points.length - 1)] ?? points[0];

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * total);
    onSelectPly(idx);
  };

  return (
    <div className="rounded-lg border border-white/10 bg-[#1e1c1a] p-2">
      <div className="mb-1 flex items-center justify-between text-[11px] text-[#a6a29a]">
        <span>Grafik Keunggulan (klik untuk lompat langkah)</span>
        <span>
          Langkah {activePly}/{total}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        onClick={handleSvgClick}
        className="h-20 w-full cursor-pointer rounded bg-[#272421]"
        preserveAspectRatio="none"
      >
        {/* Black advantage background */}
        <rect x="0" y="0" width={width} height={height} fill="#25221f" />
        {/* White advantage filled area */}
        <path d={areaPath} fill="#e6e1d6" fillOpacity="0.88" />
        {/* 50% centerline */}
        <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="#81b64c" strokeDasharray="3 3" strokeOpacity="0.45" />
        {/* Eval line */}
        <path d={linePath} fill="none" stroke="#81b64c" strokeWidth="1.6" />
        {/* Key move markers */}
        {points.map(
          (pt) =>
            pt.color && (
              <circle
                key={pt.ply}
                cx={pt.x}
                cy={pt.y}
                r="3.2"
                fill={pt.color}
                stroke="#161512"
                strokeWidth="1"
              />
            ),
        )}
        {/* Active ply indicator */}
        <line
          x1={activePoint.x}
          y1="0"
          x2={activePoint.x}
          y2={height}
          stroke="#f0c15c"
          strokeWidth="2"
        />
        <circle cx={activePoint.x} cy={activePoint.y} r="4" fill="#f0c15c" stroke="#161512" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
