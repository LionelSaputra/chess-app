import { useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Cpu,
  Crown,
  Flame,
  GraduationCap,
  Lightbulb,
  Play,
  RefreshCw,
  SearchCheck,
  Swords,
  Zap,
} from 'lucide-react';
import type {
  BoardArrow,
  NavTab,
  PuzzleTheme,
  SavedGame,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { getPlayerTierLabel } from '../storage/repository';
import { LOCAL_PUZZLES, PUZZLE_THEME_LABELS } from '../data/puzzles';
import { extractPersonalPuzzles } from '../engine/personalPuzzles';
import { explainPuzzleSolution, getPuzzleProgressiveHint } from '../engine/puzzleCoach';
import { ChessBoard } from '../components/ChessBoard';
import { PersonalInsightsCard } from '../components/PersonalInsightsCard';
import { playChessSound } from '../utils/sound';

interface DashboardPageProps {
  progress: UserProgress;
  settings: UserSettings;
  games: SavedGame[];
  totalLessons: number;
  totalOpenings: number;
  totalEndgames: number;
  onNavigate: (tab: NavTab, puzzleTheme?: PuzzleTheme) => void;
  onReviewGame: (gameId: string) => void;
}

export function DashboardPage({
  progress,
  settings,
  games,
  totalLessons,
  totalOpenings,
  totalEndgames,
  onNavigate,
  onReviewGame,
}: DashboardPageProps) {
  const tier = getPlayerTierLabel(progress);
  const recentGames = games.slice(0, 5);

  const personalBlunderCount = useMemo(() => extractPersonalPuzzles(games).length, [games]);

  const dueOpeningCount = useMemo(() => {
    const dueMap = progress.openingReviewDue ?? {};
    const now = Date.now();
    return Object.values(dueMap).filter((ts) => ts <= now).length;
  }, [progress.openingReviewDue]);

  const latestReviewedGame = useMemo(() => games.find((g) => Boolean(g.review)), [games]);
  const latestAccuracy = latestReviewedGame?.review
    ? latestReviewedGame.userColor === 'w'
      ? latestReviewedGame.review.whiteAccuracy
      : latestReviewedGame.review.blackAccuracy
    : null;

  // Ordered warm-up pool near the player's puzzle rating
  const warmupPool = useMemo(() => {
    const unsolved = LOCAL_PUZZLES.filter((p) => !progress.solvedPuzzleIds.includes(p.id));
    const source = unsolved.length > 0 ? unsolved : LOCAL_PUZZLES;
    return [...source].sort(
      (a, b) =>
        Math.abs(a.rating - progress.puzzleRating) - Math.abs(b.rating - progress.puzzleRating),
    );
  }, [progress.puzzleRating, progress.solvedPuzzleIds]);

  const [warmupIdx, setWarmupIdx] = useState(0);
  const activeWarmup = warmupPool[warmupIdx % warmupPool.length] ?? LOCAL_PUZZLES[0];

  const [boardFen, setBoardFen] = useState(() => activeWarmup.fen);
  const [plyIdx, setPlyIdx] = useState(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
    () => activeWarmup.setupMove ?? null,
  );
  const [warmupState, setWarmupState] = useState<'ready' | 'wrong' | 'solved'>('ready');
  const [showWarmupHint, setShowWarmupHint] = useState(false);
  const replyTimerRef = useRef<number | null>(null);

  const loadWarmupByOffset = (nextIdx: number) => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    const target = warmupPool[nextIdx % warmupPool.length] ?? LOCAL_PUZZLES[0];
    setWarmupIdx(nextIdx);
    setBoardFen(target.fen);
    setPlyIdx(0);
    setLastMove(target.setupMove ?? null);
    setWarmupState('ready');
    setShowWarmupHint(false);
  };

  const handleWarmupMove = (from: string, to: string, promotion?: PieceSymbol): boolean => {
    if (warmupState === 'solved') return false;
    const expected = activeWarmup.movesUci[plyIdx];
    if (!expected) return false;

    const uci = `${from}${to}${promotion ?? ''}`;
    const c = new Chess(boardFen);
    const probe = new Chess(boardFen);
    const testMove = probe.move({ from, to, promotion });
    const isExact = uci === expected || (expected.length === 4 && uci.startsWith(expected));
    const isMate = Boolean(testMove && probe.isCheckmate());

    if (!isExact && !isMate) {
      setWarmupState('wrong');
      setShowWarmupHint(true);
      playChessSound('wrong', settings.soundEnabled);
      return false;
    }

    const moved = c.move({ from, to, promotion });
    if (!moved) return false;

    setBoardFen(c.fen());
    setLastMove({ from, to });
    setShowWarmupHint(false);
    playChessSound(
      c.inCheck() ? 'check' : moved.captured ? 'capture' : 'move',
      settings.soundEnabled,
    );

    const nextPly = plyIdx + 1;
    if (isMate || nextPly >= activeWarmup.movesUci.length) {
      setPlyIdx(nextPly);
      setWarmupState('solved');
      playChessSound('correct', settings.soundEnabled);
      return true;
    }

    setPlyIdx(nextPly);
    setWarmupState('ready');

    const oppUci = activeWarmup.movesUci[nextPly];
    if (oppUci) {
      const fenSnap = c.fen();
      replyTimerRef.current = window.setTimeout(() => {
        replyTimerRef.current = null;
        const c2 = new Chess(fenSnap);
        const oppFrom = oppUci.slice(0, 2);
        const oppTo = oppUci.slice(2, 4);
        const oppPromo = oppUci.length > 4 ? (oppUci[4] as PieceSymbol) : undefined;
        const oppMove = c2.move({ from: oppFrom, to: oppTo, promotion: oppPromo });
        if (oppMove) {
          setBoardFen(c2.fen());
          setLastMove({ from: oppFrom, to: oppTo });
          setPlyIdx(nextPly + 1);
          playChessSound(
            c2.inCheck() ? 'check' : oppMove.captured ? 'capture' : 'move',
            settings.soundEnabled,
          );
        }
      }, 360);
    }

    return true;
  };

  const warmupHintObj = useMemo(() => {
    const expected = activeWarmup.movesUci[plyIdx];
    if (!showWarmupHint || !expected || warmupState === 'solved') return null;
    return getPuzzleProgressiveHint(boardFen, expected, activeWarmup.themes, 3);
  }, [activeWarmup.movesUci, activeWarmup.themes, boardFen, plyIdx, showWarmupHint, warmupState]);

  const warmupHintArrows: BoardArrow[] = warmupHintObj?.arrows ?? [];
  const warmupSolutionText = useMemo(() => explainPuzzleSolution(activeWarmup), [activeWarmup]);

  const warmupTurn = useMemo(() => new Chess(activeWarmup.fen).turn(), [activeWarmup.fen]);
  const primaryThemeLabel = PUZZLE_THEME_LABELS[activeWarmup.themes[0]] ?? 'Taktik';

  const dailyStepsDone =
    (progress.puzzlesSolved > 0 ? 1 : 0) +
    (games.length > 0 ? 1 : 0) +
    (progress.completedLessonIds.length > 0 ? 1 : 0) +
    (progress.drilledOpeningIds.length > 0 || progress.completedEndgameIds.length > 0 ? 1 : 0);

  const xpPercent = Math.min(100, Math.round((progress.xp / Math.max(1, tier.nextXp)) * 100));

  const coachMessage = useMemo(() => {
    if (warmupState === 'solved') {
      return `Tepat sekali! ${warmupSolutionText}`;
    }
    if (warmupState === 'wrong') {
      const hintLine = warmupHintObj?.text ?? activeWarmup.hint;
      return `Belum tepat — ${hintLine}`;
    }
    const parts: string[] = [];
    if (personalBlunderCount > 0) parts.push(`${personalBlunderCount} blunder pribadi siap diulang`);
    if (dueOpeningCount > 0) parts.push(`${dueOpeningCount} opening jatuh tempo`);
    if (parts.length > 0) {
      return `Kamu punya ${parts.join(' dan ')}. Coba papan pemanasan atau pilih latihan di bawah.`;
    }
    return `Gerakkan bidak ${warmupTurn === 'w' ? 'Putih' : 'Hitam'} langsung di papan pemanasan (${primaryThemeLabel}), atau mulai partai baru vs Bot Stockfish 19.`;
  }, [
    activeWarmup.hint,
    dueOpeningCount,
    personalBlunderCount,
    primaryThemeLabel,
    warmupHintObj,
    warmupSolutionText,
    warmupState,
    warmupTurn,
  ]);

  return (
    <div className="mx-auto max-w-[1220px] space-y-6 p-3.5 pb-24 sm:p-5 md:p-7">
      {/* First Viewport: CSS Grid keeps Coach + Primary CTA + Live Board inside 390x844 mobile AND 500px left board + aligned right hub on desktop */}
      <section className="grid items-start gap-4 lg:grid-cols-[500px_1fr] lg:gap-6">
        {/* Block A: Coach Companion + Primary 3D-Bevel CTA (Top on mobile, Top-Right on desktop) */}
        <div className="space-y-3 lg:col-start-2 lg:row-start-1">
          <div
            className={`flex items-start gap-3 rounded-2xl border p-3.5 transition-colors duration-200 sm:p-4 ${
              warmupState === 'solved'
                ? 'border-[#81b64c]/60 bg-[#23331c]'
                : warmupState === 'wrong'
                  ? 'border-amber-500/50 bg-[#332717]'
                  : 'border-[#2c4c6a] bg-[#1b2d3d]'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm transition-colors duration-200 sm:h-11 sm:w-11 ${
                warmupState === 'solved'
                  ? 'bg-[#81b64c] text-[#142009]'
                  : 'bg-[#38bdf8] text-[#0c1e2e]'
              }`}
            >
              {warmupState === 'solved' ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : (
                <GraduationCap className="h-6 w-6" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-[17px] font-extrabold leading-snug tracking-tight text-white sm:text-lg">
                {warmupState === 'solved'
                  ? 'Mantap! Taktik pemanasan terpecahkan'
                  : 'Coach Catur siap menemani latihanmu'}
              </h1>
              <p className="mt-0.5 text-xs leading-relaxed text-[#dcebf8] sm:text-sm">
                {coachMessage}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('play')}
            className="btn-arena-primary flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left sm:px-5 sm:py-4"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/15 text-white">
                <Swords className="h-6 w-6" />
              </div>
              <div>
                <div className="text-lg font-extrabold leading-tight tracking-tight text-white sm:text-[21px]">
                  Main vs Bot (7 Karakter)
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[#ecf7df]">
                  <span className="font-mono-num">400–2550</span> ELO • Mode Coach Live • Premove & Panah
                </div>
              </div>
            </div>
            <Play className="h-6 w-6 shrink-0 fill-white text-white" />
          </button>
        </div>

        {/* Block B: Live Playable Warm-up Board Stage (Immediately visible inside mobile first viewport + 500px left column on desktop) */}
        <div className="mx-auto w-full max-w-[348px] space-y-2 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:mx-0 lg:max-w-none lg:space-y-2.5">
          {/* Top Opponent / Mentor Bar */}
          <div className="flex items-center justify-between rounded-xl border border-[#3f3c37] bg-[#262522] px-3 py-2 sm:px-3.5 sm:py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1b2d3d] text-[#38bdf8] ring-1 ring-[#2c4c6a]">
                <GraduationCap className="h-4 w-4" />
              </div>
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-white sm:text-sm">
                  Tantangan Coach: {primaryThemeLabel}
                </span>
                <span className="font-mono-num text-xs font-semibold text-[#b5b1a9]">
                  ({activeWarmup.rating})
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {warmupState === 'solved' ? (
                <button
                  type="button"
                  onClick={() => loadWarmupByOffset(warmupIdx + 1)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#81b64c]/20 px-2.5 py-1 text-xs font-extrabold text-[#a6d973] transition hover:bg-[#81b64c]/30"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Soal Baru
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowWarmupHint((v) => !v)}
                    title="Tampilkan petunjuk panah"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#383531] px-2 py-1 text-xs font-bold text-[#e2dfd9] transition hover:bg-[#45413c]"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                    Hint
                  </button>
                  <button
                    type="button"
                    onClick={() => loadWarmupByOffset(warmupIdx + 1)}
                    title="Ganti soal pemanasan"
                    className="rounded-lg bg-[#383531] p-1.5 text-[#c4c0b9] transition hover:bg-[#45413c] hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Real Interactive Chessboard */}
          <div className="rounded-xl shadow-[0_14px_34px_rgba(0,0,0,0.4)]">
            <ChessBoard
              fen={boardFen}
              orientation={warmupTurn}
              interactive={warmupState !== 'solved'}
              lastMove={lastMove}
              arrows={warmupHintArrows}
              theme={settings.boardTheme}
              showCoordinates={settings.showCoordinates}
              allowArrows={settings.allowArrows}
              onMove={handleWarmupMove}
            />
          </div>

          {/* Bottom Player Bar */}
          <div className="flex items-center justify-between rounded-xl border border-[#3f3c37] bg-[#262522] px-3 py-2 sm:px-3.5 sm:py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#81b64c] text-xs font-extrabold text-[#16220a]">
                A
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-white sm:text-sm">
                  Anda ({tier.label})
                </span>
                <span className="font-mono-num text-xs font-semibold text-[#b5b1a9]">
                  ({progress.puzzleRating})
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-[#a6d973]">
              Giliran {warmupTurn === 'w' ? 'Putih' : 'Hitam'} • SF 19
            </span>
          </div>
        </div>

        {/* Block C: Flat Tactile Mode Launchers + Quick Tools + Daily Momentum (Zero Nested Cards) */}
        <div className="space-y-3 lg:col-start-2 lg:row-start-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onNavigate('puzzles')}
              className="arena-tile flex flex-col justify-between rounded-2xl bg-[#262522] p-4 text-left"
            >
              <div>
                <div className="flex items-center gap-2 text-base font-extrabold text-white">
                  <Zap className="h-4 w-4 text-amber-400" />
                  <span>Puzzle Rush & Taktik</span>
                </div>
                <p className="mt-1 text-xs text-[#c4c0b9]">
                  320 puzzle Lichess CC0, Rush 3 Menit & Streak.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-amber-400">
                <span>
                  ELO <span className="font-mono-num">{progress.puzzleRating}</span> • Rush{' '}
                  <span className="font-mono-num">{progress.bestPuzzleRush ?? 0}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('review')}
              className="arena-tile flex flex-col justify-between rounded-2xl bg-[#262522] p-4 text-left"
            >
              <div>
                <div className="flex items-center gap-2 text-base font-extrabold text-white">
                  <SearchCheck className="h-4 w-4 text-sky-400" />
                  <span>Game Review & What-If</span>
                </div>
                <p className="mt-1 text-xs text-[#c4c0b9]">
                  Akurasi langkah, Import PGN & Retry Mistakes.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-sky-400">
                <span>
                  {latestAccuracy !== null ? (
                    <>
                      Akurasi terakhir <span className="font-mono-num">{latestAccuracy}%</span>
                    </>
                  ) : (
                    <>
                      <span className="font-mono-num">{games.length}</span> partai tersimpan
                    </>
                  )}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('curriculum')}
              className="arena-tile flex flex-col justify-between rounded-2xl bg-[#262522] p-4 text-left"
            >
              <div>
                <div className="flex items-center gap-2 text-base font-extrabold text-white">
                  <GraduationCap className="h-4 w-4 text-[#95c95e]" />
                  <span>Kurikulum {totalLessons} Materi</span>
                </div>
                <p className="mt-1 text-xs text-[#c4c0b9]">
                  4 tingkat terarah dari Pemula hingga Pro.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-[#95c95e]">
                <span>
                  <span className="font-mono-num">
                    {progress.completedLessonIds.length}/{totalLessons}
                  </span>{' '}
                  selesai
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('openings')}
              className="arena-tile flex flex-col justify-between rounded-2xl bg-[#262522] p-4 text-left"
            >
              <div>
                <div className="flex items-center gap-2 text-base font-extrabold text-white">
                  <Compass className="h-4 w-4 text-teal-400" />
                  <span>Opening & Drill</span>
                </div>
                <p className="mt-1 text-xs text-[#c4c0b9]">
                  Italian, Sicilian & London dengan jadwal ulang.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-teal-400">
                <span>
                  {dueOpeningCount > 0 ? (
                    <>
                      <span className="font-mono-num">{dueOpeningCount}</span> jatuh tempo
                    </>
                  ) : (
                    <>
                      <span className="font-mono-num">
                        {progress.drilledOpeningIds.length}/{totalOpenings}
                      </span>{' '}
                      dikuasai
                    </>
                  )}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          </div>

          {/* Secondary Tools Row: Endgame + Free Analysis (Unclipped at 390px) */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('endgames')}
              className="btn-arena-secondary flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold"
            >
              <span className="inline-flex items-center gap-2">
                <Crown className="h-4 w-4 shrink-0 text-rose-400" />
                <span>Endgame</span>
              </span>
              <span className="font-mono-num shrink-0 text-[#c4c0b9]">
                {progress.completedEndgameIds.length}/{totalEndgames}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="btn-arena-secondary flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold"
            >
              <span className="inline-flex items-center gap-2">
                <Cpu className="h-4 w-4 shrink-0 text-sky-400" />
                <span>Analisis</span>
              </span>
              <span className="font-mono-num shrink-0 text-[#c4c0b9]">PV3</span>
            </button>
          </div>

          {/* Truthful Daily Momentum Strip (0% fill when 0 XP) */}
          <div className="rounded-xl border border-[#3f3c37] bg-[#262522] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-white">
                <Flame className="h-4 w-4 text-amber-400" />
                Streak <span className="font-mono-num">{progress.streakDays}</span> Hari •{' '}
                <span className="font-mono-num">{dailyStepsDone}/4</span> pilar dicoba
              </span>
              <span className="text-[#95c95e]">
                <span className="font-mono-num">{progress.xp}</span> /{' '}
                <span className="font-mono-num">{tier.nextXp}</span> XP
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1f1e1b]">
              <div
                style={{ width: `${xpPercent}%` }}
                className="h-full rounded-full bg-[#81b64c] transition-all duration-300"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Personal Coach Insights (Cross-Game Analysis) */}
      <PersonalInsightsCard games={games} onAction={onNavigate} />

      {/* Recent Bot Games (No Nested Empty-State Card) */}
      <section className="arena-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-white">Partai Terakhir vs Bot</h2>
          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="text-xs font-bold text-[#95c95e] hover:underline"
          >
            Lihat Semua Riwayat
          </button>
        </div>

        {recentGames.length === 0 ? (
          <p className="border-t border-[#3a3733] pt-4 text-center text-sm text-[#c4c0b9]">
            Belum ada partai tersimpan. Mainkan 1 partai di{' '}
            <strong className="text-white">Main vs Bot</strong> lalu bedah akurasimu di{' '}
            <strong className="text-white">Game Review</strong>.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#3f3c37] text-[11px] font-bold uppercase tracking-wider text-[#aba79f]">
                  <th className="py-2 pr-3">Hasil</th>
                  <th className="py-2 pr-3">Lawan</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2 pr-3">Langkah</th>
                  <th className="py-2 pr-3">Akurasi</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#36332f]">
                {recentGames.map((g) => {
                  const acc = g.review
                    ? g.userColor === 'w'
                      ? g.review.whiteAccuracy
                      : g.review.blackAccuracy
                    : null;
                  return (
                    <tr key={g.id} className="transition hover:bg-[#302e2b]/60">
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                            g.result === 'win'
                              ? 'bg-[#81b64c]/20 text-[#a6d973]'
                              : g.result === 'loss'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-[#3c3935] text-[#e2dfd9]'
                          }`}
                        >
                          {g.result === 'win' ? 'Menang' : g.result === 'loss' ? 'Kalah' : 'Seri'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-bold text-white">
                        {g.botName}{' '}
                        <span className="font-mono-num text-xs font-semibold text-[#b5b1a9]">
                          ({g.botElo})
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#c4c0b9]">
                        {g.userColor === 'w' ? 'Putih' : 'Hitam'} •{' '}
                        {g.mode === 'coach' ? 'Coach' : 'Challenge'}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#c4c0b9]">
                        <span className="font-mono-num">{g.movesSan.length}</span> ply
                      </td>
                      <td className="font-mono-num py-3 pr-3 text-xs font-bold text-[#a6d973]">
                        {acc !== null ? `${acc}%` : '—'}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onReviewGame(g.id)}
                          className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-[#a6d973]"
                        >
                          <SearchCheck className="h-3.5 w-3.5" />
                          {g.review ? 'Buka Review' : 'Review'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
