import { ArrowRight, BrainCircuit, Sparkles, TrendingUp } from 'lucide-react';
import type { NavTab, PuzzleTheme, SavedGame } from '../types/chess';
import { computePersonalInsights } from '../engine/coachInsights';

interface PersonalInsightsCardProps {
  games: SavedGame[];
  onAction: (tab: NavTab, puzzleTheme?: PuzzleTheme) => void;
}

export function PersonalInsightsCard({ games, onAction }: PersonalInsightsCardProps) {
  const insights = computePersonalInsights(games);

  if (!insights) {
    return (
      <section className="arena-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1b2d3d] text-[#38bdf8] ring-1 ring-[#2c4c6a]">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Personal Coach Insights</h2>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-[#c4c0b9]">
                Review minimal 1 partai di <strong className="text-white">Game Review</strong> untuk melihat tren akurasi, fase terlemah (Opening/Middlegame/Endgame), dan pola kesalahan yang paling sering terjadi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAction('review')}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-[#a6d973]"
          >
            Buka Game Review
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="arena-panel space-y-4 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3a3733] pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <BrainCircuit className="h-5 w-5 text-[#38bdf8]" />
          <h2 className="text-base font-extrabold text-white">Personal Coach Insights</h2>
          <span className="font-mono-num rounded-full bg-[#302e2b] px-2.5 py-0.5 text-[11px] font-bold text-[#c4c0b9]">
            {insights.reviewedGamesCount} partai dianalisis
          </span>
        </div>
        <div className="font-mono-num inline-flex items-center gap-1.5 text-xs font-bold text-[#95c95e]">
          <TrendingUp className="h-4 w-4" />
          Rata-rata {insights.avgAccuracy}% (Terbaik {insights.bestAccuracy}%)
        </div>
      </div>

      {/* Flat Two-Column Split (no nested cards) */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div className="text-xs font-bold text-[#d2cec7]">Akurasi per Fase Permainan</div>
          <div className="space-y-2.5">
            {insights.phaseStats.map((ps) => (
              <div key={ps.phase}>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#e2dfd9]">{ps.label}</span>
                  <span className="font-mono-num font-bold text-white">{ps.avgAccuracy}%</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#1f1e1b]">
                  <div
                    style={{ width: `${Math.min(100, ps.avgAccuracy)}%` }}
                    className={`h-full rounded-full ${
                      ps.avgAccuracy >= 80
                        ? 'bg-[#81b64c]'
                        : ps.avgAccuracy >= 65
                          ? 'bg-amber-400'
                          : 'bg-rose-400'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="font-mono-num flex flex-wrap gap-4 border-t border-[#3a3733] pt-2.5 text-xs text-[#c4c0b9]">
            <span>
              Brilliant/Great:{' '}
              <strong className="text-[#26c2a3]">{insights.totalBrilliants}</strong>
            </span>
            <span>
              Mistake: <strong className="text-amber-400">{insights.totalMistakes}</strong>
            </span>
            <span>
              Blunder: <strong className="text-rose-400">{insights.totalBlunders}</strong>
            </span>
          </div>
        </div>

        {/* Recommendation Column */}
        <div className="flex flex-col justify-between rounded-xl border border-[#2c4c6a] bg-[#1b2d3d] p-4">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-white">
              <Sparkles className="h-4 w-4 shrink-0 text-[#38bdf8]" />
              {insights.recommendation.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#dcebf8]">
              {insights.recommendation.description}
            </p>
            {insights.topWeakMotifs.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {insights.topWeakMotifs.map((m) => (
                  <span
                    key={m.tag}
                    className="font-mono-num rounded-md bg-[#12202d] px-2 py-0.5 text-[11px] font-bold text-amber-300"
                  >
                    #{m.tag} ({m.count}x)
                  </span>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              onAction(
                insights.recommendation.targetTab,
                insights.recommendation.suggestedPuzzleTheme,
              )
            }
            className="btn-arena-primary mt-3.5 inline-flex w-fit items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            {insights.recommendation.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
