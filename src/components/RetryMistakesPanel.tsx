import type { GameReviewData } from '../types/chess';

export interface RetryModeState {
  mistakeIndices: number[];
  cursor: number;
  solved: number;
  status: 'asking' | 'wrong' | 'correct';
  hintShown: boolean;
  message: string;
}

interface RetryMistakesPanelProps {
  retryMode: RetryModeState;
  review: GameReviewData;
  onShowHint: () => void;
  onNextMistake: () => void;
  onFinish: () => void;
}

export function RetryMistakesPanel({
  retryMode,
  review,
  onShowHint,
  onNextMistake,
  onFinish,
}: RetryMistakesPanelProps) {
  const hasMore = retryMode.cursor + 1 < retryMode.mistakeIndices.length;
  const currentMistakeExists = Boolean(review.plies[retryMode.mistakeIndices[retryMode.cursor]]);
  if (!currentMistakeExists) return null;

  return (
    <div className="arena-panel space-y-3 rounded-2xl border-amber-500/40 p-5">
      <div className="font-mono-num text-xs font-extrabold text-amber-300">
        Latihan Coba Ulang Kesalahan ({retryMode.cursor + 1}/{retryMode.mistakeIndices.length})
      </div>
      <p className="text-sm leading-relaxed text-white">{retryMode.message}</p>
      <div className="flex flex-wrap gap-2 pt-1">
        {retryMode.status !== 'correct' && (
          <button
            type="button"
            onClick={onShowHint}
            className="btn-arena-amber rounded-xl px-3.5 py-2 text-xs font-extrabold"
          >
            Tampilkan Hint
          </button>
        )}
        {retryMode.status === 'correct' && hasMore && (
          <button
            type="button"
            onClick={onNextMistake}
            className="btn-arena-primary rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            Kesalahan Berikutnya →
          </button>
        )}
        {retryMode.status === 'correct' && !hasMore && (
          <button
            type="button"
            onClick={onFinish}
            className="btn-arena-primary rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            Selesai! ({retryMode.solved}/{retryMode.mistakeIndices.length} Tuntas)
          </button>
        )}
      </div>
    </div>
  );
}
