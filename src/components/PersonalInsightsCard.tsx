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
      <section className="rounded-xl border border-white/10 bg-[#262421] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#81b64c]/15 text-[#95c95e]">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#f0ece4]">Personal Coach Insights</h2>
              <p className="mt-0.5 text-xs text-[#a6a29a]">
                Review minimal 1 partai di <strong>Game Review</strong> untuk melihat tren akurasi, fase terlemah (Opening/Middlegame/Endgame), dan pola kesalahan yang paling sering terjadi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAction('review')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3.5 py-2 text-xs font-bold text-[#a6d973] ring-1 ring-[#81b64c]/30 hover:bg-[#413d38]"
          >
            Buka Game Review
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-[#81b64c]/30 bg-gradient-to-br from-[#262421] to-[#1f241c] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-5 w-5 text-[#95c95e]" />
          <h2 className="text-base font-extrabold text-[#f0ece4]">Personal Coach Insights</h2>
          <span className="rounded-full bg-[#161512] px-2.5 py-0.5 text-[11px] font-semibold text-[#a6a29a]">
            {insights.reviewedGamesCount} partai dianalisis
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#95c95e]">
          <TrendingUp className="h-4 w-4" />
          Rata-rata Akurasi: {insights.avgAccuracy}% (Terbaik {insights.bestAccuracy}%)
        </div>
      </div>

      {/* Metrics + Phase Breakdown */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg bg-[#191715] p-3.5 space-y-2.5 ring-1 ring-white/5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6a29a]">
            Akurasi per Fase Permainan
          </div>
          <div className="space-y-2">
            {insights.phaseStats.map((ps) => (
              <div key={ps.phase}>
                <div className="flex justify-between text-xs">
                  <span className="text-[#d6d1c7]">{ps.label}</span>
                  <span className="font-mono font-bold text-[#f0ece4]">{ps.avgAccuracy}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#2e2b27]">
                  <div
                    style={{ width: `${Math.min(100, ps.avgAccuracy)}%` }}
                    className={`h-full rounded-full ${
                      ps.avgAccuracy >= 80
                        ? 'bg-[#81b64c]'
                        : ps.avgAccuracy >= 65
                          ? 'bg-amber-400'
                          : 'bg-red-400'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-white/5 pt-2 text-[11px] text-[#b8b3a8]">
            <span>
              Brilliant/Great: <strong className="text-[#26c2a3]">{insights.totalBrilliants}</strong>
            </span>
            <span>
              Mistake: <strong className="text-amber-400">{insights.totalMistakes}</strong>
            </span>
            <span>
              Blunder: <strong className="text-red-400">{insights.totalBlunders}</strong>
            </span>
          </div>
        </div>

        {/* Recommendation Box */}
        <div className="flex flex-col justify-between rounded-lg border border-[#81b64c]/30 bg-[#81b64c]/10 p-3.5">
          <div>
            <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#a6d973]">
              <Sparkles className="h-3.5 w-3.5" />
              Rekomendasi Latihan Coach
            </div>
            <h3 className="mt-1 text-sm font-extrabold text-[#f0ece4]">
              {insights.recommendation.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#d9e5cc]">
              {insights.recommendation.description}
            </p>
            {insights.topWeakMotifs.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {insights.topWeakMotifs.map((m) => (
                  <span
                    key={m.tag}
                    className="rounded bg-[#161512]/80 px-2 py-0.5 text-[10px] font-semibold text-amber-300"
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
            className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#81b64c] px-3.5 py-2 text-xs font-extrabold text-[#161512] transition hover:bg-[#95c95e]"
          >
            {insights.recommendation.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
