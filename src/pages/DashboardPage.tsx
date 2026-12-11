import {
  ArrowRight,
  Compass,
  Crown,
  Flame,
  GraduationCap,
  Puzzle,
  SearchCheck,
  Swords,
  Trophy,
} from 'lucide-react';
import type { NavTab, PuzzleTheme, SavedGame, UserProgress } from '../types/chess';
import { getPlayerTierLabel } from '../storage/repository';
import { PersonalInsightsCard } from '../components/PersonalInsightsCard';

interface DashboardPageProps {
  progress: UserProgress;
  games: SavedGame[];
  totalLessons: number;
  totalOpenings: number;
  totalEndgames: number;
  onNavigate: (tab: NavTab, puzzleTheme?: PuzzleTheme) => void;
  onReviewGame: (gameId: string) => void;
}

export function DashboardPage({
  progress,
  games,
  totalLessons,
  totalOpenings,
  totalEndgames,
  onNavigate,
  onReviewGame,
}: DashboardPageProps) {
  const tier = getPlayerTierLabel(progress);
  const recentGames = games.slice(0, 4);

  const pillars: {
    tab: NavTab;
    title: string;
    desc: string;
    stat: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }[] = [
    {
      tab: 'play',
      title: 'Main vs Bot',
      desc: '7 karakter Bot (400–2550 ELO) dengan Mode Coach Live & Mode Challenge.',
      stat: `${games.length} partai dimainkan`,
      icon: Swords,
      accent: 'text-[#95c95e] bg-[#81b64c]/15',
    },
    {
      tab: 'review',
      title: 'Game Review & Coach',
      desc: 'Bedah akurasi, Blunder/Brilliant, Show Moves, What-If & Retry Mistakes.',
      stat: `${games.filter((g) => Boolean(g.review)).length} partai di-review`,
      icon: SearchCheck,
      accent: 'text-sky-400 bg-sky-500/15',
    },
    {
      tab: 'curriculum',
      title: 'Kurikulum Pemula–Pro',
      desc: '4 tingkat terstruktur dari gerak bidak sampai profilaksis & pengorbanan.',
      stat: `${progress.completedLessonIds.length}/${totalLessons} pelajaran selesai`,
      icon: GraduationCap,
      accent: 'text-amber-400 bg-amber-500/15',
    },
    {
      tab: 'puzzles',
      title: 'Puzzle Taktik',
      desc: 'Latihan Fork, Pin, Skewer, Mate + Daily Puzzle Lichess (offline-ready).',
      stat: `Rating ${progress.puzzleRating} • ${progress.puzzlesSolved} selesai`,
      icon: Puzzle,
      accent: 'text-purple-400 bg-purple-500/15',
    },
    {
      tab: 'openings',
      title: 'Opening Explorer & Drill',
      desc: 'Pahami ide pembukaan populer (Italian, Sicilian, London, dll) + latihan drill.',
      stat: `${progress.drilledOpeningIds.length}/${totalOpenings} opening dikuasai`,
      icon: Compass,
      accent: 'text-teal-400 bg-teal-500/15',
    },
    {
      tab: 'endgames',
      title: 'Endgame Trainer',
      desc: 'Praktik langsung sekakmat dasar, Oposisi Pion, Lucena & Philidor vs Stockfish.',
      stat: `${progress.completedEndgameIds.length}/${totalEndgames} endgame tuntas`,
      icon: Crown,
      accent: 'text-rose-400 bg-rose-500/15',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 pb-20 md:p-6">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#262421] via-[#211f1c] to-[#1a2216] p-6 shadow-xl">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#81b64c]/20 px-3 py-1 text-xs font-bold text-[#a6d973]">
              <Trophy className="h-3.5 w-3.5" />
              Jalur Belajar: {tier.label}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#f0ece4] md:text-3xl">
              Selamat Datang di CaturCoach
            </h1>
            <p className="mt-1 max-w-xl text-sm text-[#b9b4aa]">
              Belajar catur dari nol sampai pro dengan penjelasan ide di balik setiap langkah — 100% lokal di browser dengan engine Stockfish 19.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('play')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#81b64c] px-5 py-3 text-sm font-bold text-[#161512] shadow-lg transition hover:bg-[#95c95e]"
            >
              <Swords className="h-4 w-4" />
              Main vs Bot
            </button>
            <button
              type="button"
              onClick={() => onNavigate('curriculum')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#2e2b27] px-4 py-3 text-sm font-semibold text-[#f0ece4] transition hover:bg-[#3a3631]"
            >
              <GraduationCap className="h-4 w-4 text-amber-400" />
              Mulai Kurikulum
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[#1a1816]/80 p-3.5 ring-1 ring-white/5">
            <div className="text-xs text-[#a6a29a]">Streak Harian</div>
            <div className="mt-1 flex items-center gap-1.5 text-xl font-extrabold text-amber-400">
              <Flame className="h-5 w-5" />
              {progress.streakDays} hari
            </div>
          </div>
          <div className="rounded-xl bg-[#1a1816]/80 p-3.5 ring-1 ring-white/5">
            <div className="text-xs text-[#a6a29a]">Estimasi Rating Bot</div>
            <div className="mt-1 text-xl font-extrabold text-[#f0ece4]">{progress.challengeRating}</div>
          </div>
          <div className="rounded-xl bg-[#1a1816]/80 p-3.5 ring-1 ring-white/5">
            <div className="text-xs text-[#a6a29a]">Rating Puzzle</div>
            <div className="mt-1 text-xl font-extrabold text-purple-300">{progress.puzzleRating}</div>
          </div>
          <div className="rounded-xl bg-[#1a1816]/80 p-3.5 ring-1 ring-white/5">
            <div className="text-xs text-[#a6a29a]">Total XP Belajar</div>
            <div className="mt-1 text-xl font-extrabold text-[#95c95e]">{progress.xp} XP</div>
          </div>
        </div>
      </section>

      {/* Personal Coach Insights (Cross-Game Analysis) */}
      <PersonalInsightsCard games={games} onAction={onNavigate} />

      {/* 6 Pillars Grid */}
      <section>
        <h2 className="mb-3 text-lg font-bold text-[#f0ece4]">6 Pilar Belajar Catur</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <button
                key={p.tab}
                type="button"
                onClick={() => onNavigate(p.tab)}
                className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#262421] p-5 text-left transition hover:border-[#81b64c]/50 hover:bg-[#2c2926]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${p.accent}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#78746c] transition group-hover:translate-x-1 group-hover:text-[#95c95e]" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-[#f0ece4]">{p.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#b2ada3]">{p.desc}</p>
                </div>
                <div className="mt-4 border-t border-white/5 pt-2.5 text-xs font-semibold text-[#d6d1c7]">
                  {p.stat}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Bot Games */}
      <section className="rounded-xl border border-white/10 bg-[#262421] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#f0ece4]">Partai Terakhir vs Bot</h2>
          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="text-xs font-semibold text-[#95c95e] hover:underline"
          >
            Lihat Semua Riwayat
          </button>
        </div>

        {recentGames.length === 0 ? (
          <div className="rounded-lg bg-[#1d1b18] p-5 text-center text-sm text-[#a6a29a]">
            Belum ada partai tersimpan. Mainkan 1 partai di <strong className="text-[#f0ece4]">Main vs Bot</strong> lalu bedah akurasimu di <strong className="text-[#f0ece4]">Game Review</strong>!
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {recentGames.map((g) => (
              <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                        g.result === 'win'
                          ? 'bg-[#81b64c]/20 text-[#95c95e]'
                          : g.result === 'loss'
                            ? 'bg-red-500/20 text-red-400'
                            : 'bg-white/10 text-[#d6d1c7]'
                      }`}
                    >
                      {g.result === 'win' ? 'Menang' : g.result === 'loss' ? 'Kalah' : 'Seri'}
                    </span>
                    <span className="text-sm font-semibold text-[#f0ece4]">
                      vs {g.botName} ({g.botElo})
                    </span>
                    <span className="rounded bg-[#34312d] px-1.5 py-0.5 text-[10px] text-[#b8b3a8]">
                      {g.mode === 'coach' ? 'Mode Coach' : 'Challenge'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#9c978d]">
                    {g.movesSan.length} ply • {g.termination}
                    {g.review &&
                      ` • Akurasi kamu: ${g.userColor === 'w' ? g.review.whiteAccuracy : g.review.blackAccuracy}%`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onReviewGame(g.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c]/20 px-3 py-1.5 text-xs font-bold text-[#a6d973] ring-1 ring-[#81b64c]/40 transition hover:bg-[#81b64c]/30"
                >
                  <SearchCheck className="h-3.5 w-3.5" />
                  {g.review ? 'Buka Review' : 'Review Game'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
