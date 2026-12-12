import { CheckCircle2 } from 'lucide-react';
import type { PuzzleItem } from '../types/chess';

interface PuzzleListCardProps {
  puzzles: PuzzleItem[];
  activePuzzleId: string;
  solvedPuzzleIds: readonly string[];
  totalSolvedCount: number;
  onSelect: (pz: PuzzleItem) => void;
}

export function PuzzleListCard({
  puzzles,
  activePuzzleId,
  solvedPuzzleIds,
  totalSolvedCount,
  onSelect,
}: PuzzleListCardProps) {
  return (
    <div className="arena-panel rounded-2xl p-4">
      <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-[#d2cec7]">
        <span>Daftar Puzzle ({puzzles.length})</span>
        <span className="font-mono-num text-[#95c95e]">Selesai: {totalSolvedCount}</span>
      </div>
      <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
        {puzzles.slice(0, 30).map((pz) => {
          const isCur = pz.id === activePuzzleId;
          const isDone = solvedPuzzleIds.includes(pz.id);
          return (
            <button
              key={pz.id}
              type="button"
              onClick={() => onSelect(pz)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                isCur
                  ? 'bg-[#2a3521] font-extrabold text-white ring-1 ring-[#81b64c]'
                  : 'bg-[#302e2b] font-semibold text-[#d2cec7] hover:bg-[#383531] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#95c95e]" />}
                <span className="truncate">{pz.title}</span>
              </span>
              <span className="font-mono-num ml-2 shrink-0 text-[11px] text-[#b5b1a9]">
                {pz.rating}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
