import type { EngineScore, PieceColor } from '../types/chess';
import { formatScore, scoreToWinPercent } from '../engine/moveClassifier';

interface EvalBarProps {
  score: EngineScore;
  orientation?: PieceColor;
  horizontal?: boolean;
}

export function EvalBar({ score, orientation = 'w', horizontal = false }: EvalBarProps) {
  const whitePct = Math.max(4, Math.min(96, scoreToWinPercent(score)));
  const label = formatScore(score);
  const whiteAdvantage =
    (score.type === 'mate' && score.value > 0) || (score.type === 'cp' && score.value >= 0);

  if (horizontal) {
    return (
      <div className="relative h-5 w-full overflow-hidden rounded bg-[#2c2926] ring-1 ring-white/10">
        <div
          style={{ width: `${whitePct}%` }}
          className="h-full bg-[#e8e4dc] transition-all duration-300"
        />
        <span
          className={`absolute top-1/2 -translate-y-1/2 text-[10px] font-bold ${
            whiteAdvantage ? 'left-2 text-[#1d1b18]' : 'right-2 text-[#f0ece4]'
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
    <div className="relative flex h-full w-7 shrink-0 flex-col overflow-hidden rounded-md bg-[#2c2926] ring-1 ring-white/10">
      <div
        style={{ height: `${bottomWhite ? 100 - whitePct : whitePct}%` }}
        className={`w-full transition-all duration-300 ${bottomWhite ? 'bg-[#2c2926]' : 'bg-[#ece8e0]'}`}
      />
      <div
        style={{ height: `${bottomWhite ? whitePct : 100 - whitePct}%` }}
        className={`w-full transition-all duration-300 ${bottomWhite ? 'bg-[#ece8e0]' : 'bg-[#2c2926]'}`}
      />
      <span
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 text-[9px] font-extrabold tracking-tight ${
          whiteAdvantage
            ? bottomWhite
              ? 'bottom-1.5 text-[#1d1b18]'
              : 'top-1.5 text-[#1d1b18]'
            : bottomWhite
              ? 'top-1.5 text-[#f0ece4]'
              : 'bottom-1.5 text-[#f0ece4]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
