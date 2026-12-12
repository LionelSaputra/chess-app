import type { EngineScore, PieceColor } from '../types/chess';
import { formatScore } from '../engine/moveClassifier';

interface EvalBarProps {
  score: EngineScore;
  orientation?: PieceColor;
  horizontal?: boolean;
}

/** Chess.com-style responsive visual scale for the eval bar (steeper than win% so ±0.5..±3.0 swings read clearly). */
function scoreToBarPercent(score: EngineScore): number {
  if (score.type === 'mate') {
    if (score.value > 0) return 100;
    if (score.value < 0) return 0;
    return 50;
  }
  const clampedCp = Math.max(-1500, Math.min(1500, score.value));
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.0062 * clampedCp)) - 1);
  return Math.max(4, Math.min(96, pct));
}

export function EvalBar({ score, orientation = 'w', horizontal = false }: EvalBarProps) {
  const whitePct = scoreToBarPercent(score);
  const label = formatScore(score);
  const whiteAdvantage =
    (score.type === 'mate' && score.value > 0) || (score.type === 'cp' && score.value >= 0);

  if (horizontal) {
    return (
      <div className="relative h-5 w-full overflow-hidden rounded-lg bg-[#262522] ring-1 ring-[#45413c]">
        <div
          style={{ width: `${whitePct}%` }}
          className="h-full bg-[#f0ede6] transition-[width] duration-500 ease-out"
        />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-black/35" />
        <span
          className={`font-mono-num absolute top-1/2 -translate-y-1/2 text-[10px] font-extrabold ${
            whiteAdvantage ? 'left-2 text-[#1d1b18]' : 'right-2 text-white'
          }`}
        >
          {label}
        </span>
      </div>
    );
  }

  // Vertical eval bar aligned with board orientation
  const bottomWhite = orientation === 'w';
  return (
    <div className="relative flex h-full w-8 shrink-0 flex-col overflow-hidden rounded-lg bg-[#262522] ring-1 ring-[#45413c]">
      <div
        style={{ height: `${bottomWhite ? 100 - whitePct : whitePct}%` }}
        className={`w-full transition-[height] duration-500 ease-out ${bottomWhite ? 'bg-[#262522]' : 'bg-[#f0ede6]'}`}
      />
      <div
        style={{ height: `${bottomWhite ? whitePct : 100 - whitePct}%` }}
        className={`w-full transition-[height] duration-500 ease-out ${bottomWhite ? 'bg-[#f0ede6]' : 'bg-[#262522]'}`}
      />
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/35" />
      <span
        className={`font-mono-num pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] font-extrabold tracking-tight ${
          whiteAdvantage
            ? bottomWhite
              ? 'bottom-1.5 text-[#1d1b18]'
              : 'top-1.5 text-[#1d1b18]'
            : bottomWhite
              ? 'top-1.5 text-white'
              : 'bottom-1.5 text-white'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
