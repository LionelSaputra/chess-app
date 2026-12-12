import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  Check,
  Cloud,
  CloudOff,
  Cpu,
  Eye,
  Flame,
  Lightbulb,
  Puzzle,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type {
  BoardArrow,
  PieceColor,
  PuzzleItem,
  PuzzleTheme,
  SavedGame,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { LOCAL_PUZZLES, PUZZLE_THEME_LABELS } from '../data/puzzles';
import {
  explainPuzzleSolution,
  explainWrongPuzzleMove,
  getPuzzleProgressiveHint,
  type WrongMoveRefutation,
} from '../engine/puzzleCoach';
import { extractPersonalPuzzles } from '../engine/personalPuzzles';
import { fetchDailyPuzzle } from '../services/lichessPuzzle';
import { computePuzzleRatingDelta } from '../storage/repository';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { PuzzleModeBanners } from '../components/PuzzleModeBanners';
import { PuzzleListCard } from '../components/PuzzleListCard';
import { playChessSound } from '../utils/sound';

interface PuzzlesPageProps {
  progress: UserProgress;
  settings: UserSettings;
  games: SavedGame[];
  initialTheme?: PuzzleTheme | 'all' | null;
  onClearInitialTheme?: () => void;
  onPuzzleResult: (
    puzzleId: string,
    puzzleRating: number,
    outcome: 'win' | 'loss' | 'retry',
  ) => void;
  onStreakRecord: (streakCount: number) => void;
  onRushRecord: (rushScore: number) => void;
  onOpenInAnalysis?: (fen: string) => void;
}

type PuzzleMode = 'adaptive' | 'rush' | 'streak';
type ThemeFilter = PuzzleTheme | 'all' | 'personal';

const ALL_THEMES = Object.keys(PUZZLE_THEME_LABELS) as PuzzleTheme[];
const RUSH_DURATION_SEC = 180;
const RUSH_MAX_STRIKES = 3;

function buildDifficultyLadder(): PuzzleItem[] {
  // Ascending difficulty ladder with light jitter inside rating bands so every run feels fresh
  return [...LOCAL_PUZZLES].sort(
    (a, b) => a.rating - b.rating + (Math.random() - 0.5) * 140,
  );
}

export function pickNextAdaptivePuzzle(
  pool: PuzzleItem[],
  activeId: string,
  solvedIds: readonly string[],
  seenIds: ReadonlySet<string>,
): { next: PuzzleItem | null; resetSeen: boolean } {
  if (pool.length === 0) return { next: null, resetSeen: false };
  if (pool.length === 1) return { next: pool[0], resetSeen: false };

  const solvedSet = new Set(solvedIds);
  const unsolved = pool.filter((p) => !solvedSet.has(p.id) && p.id !== activeId);
  if (unsolved.length > 0) {
    const unseenUnsolved = unsolved.find((p) => !seenIds.has(p.id));
    return { next: unseenUnsolved ?? unsolved[0], resetSeen: !unseenUnsolved };
  }

  const unseenSolved = pool.find((p) => p.id !== activeId && !seenIds.has(p.id));
  if (unseenSolved) {
    return { next: unseenSolved, resetSeen: false };
  }

  const fresh = pool.find((p) => p.id !== activeId) ?? pool[0];
  return { next: fresh, resetSeen: true };
}

export function PuzzlesPage({
  progress,
  settings,
  games,
  initialTheme = null,
  onClearInitialTheme,
  onPuzzleResult,
  onStreakRecord,
  onRushRecord,
  onOpenInAnalysis,
}: PuzzlesPageProps) {
  const [puzzleMode, setPuzzleMode] = useState<PuzzleMode>('adaptive');
  const [selectedTheme, setSelectedTheme] = useState<ThemeFilter>(initialTheme ?? 'all');
  const [dailyInfo, setDailyInfo] = useState<{
    puzzle: PuzzleItem;
    online: boolean;
    notice?: string;
  } | null>(null);
  const [loadingDaily, setLoadingDaily] = useState(false);

  // Puzzle Streak state (1-life untimed)
  const [streakQueue, setStreakQueue] = useState<PuzzleItem[]>(() => buildDifficultyLadder());
  const [streakCount, setStreakCount] = useState(0);
  const [streakEnded, setStreakEnded] = useState(false);

  // Puzzle Rush state (3 minutes, 3 strikes)
  const [rushQueue, setRushQueue] = useState<PuzzleItem[]>(() => buildDifficultyLadder());
  const [rushIndex, setRushIndex] = useState(0);
  const [rushScore, setRushScore] = useState(0);
  const [rushStrikes, setRushStrikes] = useState(0);
  const [rushTimeLeft, setRushTimeLeft] = useState(RUSH_DURATION_SEC);
  const [rushEnded, setRushEnded] = useState(false);

  // Active puzzle state
  const [activePuzzle, setActivePuzzle] = useState<PuzzleItem>(() => LOCAL_PUZZLES[0]);
  const [fen, setFen] = useState(() => LOCAL_PUZZLES[0].fen);
  const [plyIndex, setPlyIndex] = useState(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
    () => LOCAL_PUZZLES[0]?.setupMove ?? null,
  );
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [hadMistake, setHadMistake] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const [revealedSolution, setRevealedSolution] = useState(false);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [wrongRefutation, setWrongRefutation] = useState<WrongMoveRefutation | null>(null);
  const [refutingWrong, setRefutingWrong] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [sessionLog, setSessionLog] = useState<('win' | 'loss')[]>([]);

  const chessRef = useRef<Chess>(new Chess(LOCAL_PUZZLES[0].fen));
  const replyTimerRef = useRef<number | null>(null);
  const refuteAbortRef = useRef<AbortController | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set([LOCAL_PUZZLES[0].id]));
  const rushSavedRef = useRef(false);

  const personalPuzzles = useMemo(() => extractPersonalPuzzles(games), [games]);

  const clearReplyTimer = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    refuteAbortRef.current?.abort();
    refuteAbortRef.current = null;
  };

  useEffect(() => clearReplyTimer, []);

  useEffect(() => {
    if (initialTheme) {
      setPuzzleMode('adaptive');
      setSelectedTheme(initialTheme);
      onClearInitialTheme?.();
    }
  }, [initialTheme, onClearInitialTheme]);

  // Puzzle Rush 1-second countdown
  useEffect(() => {
    if (puzzleMode !== 'rush' || rushEnded) return;
    const timer = window.setInterval(() => {
      setRushTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [puzzleMode, rushEnded]);

  // End Puzzle Rush cleanly outside state updaters when timer hits 0
  useEffect(() => {
    if (puzzleMode !== 'rush' || rushEnded || rushTimeLeft > 0) return;
    clearReplyTimer();
    setRushEnded(true);
    playChessSound('end', settings.soundEnabled);
    if (!rushSavedRef.current) {
      rushSavedRef.current = true;
      onRushRecord(rushScore);
    }
  }, [puzzleMode, rushEnded, rushTimeLeft, rushScore, settings.soundEnabled, onRushRecord]);

  const filteredPool = useMemo(() => {
    const base =
      selectedTheme === 'personal'
        ? personalPuzzles
        : selectedTheme === 'all'
          ? LOCAL_PUZZLES
          : LOCAL_PUZZLES.filter((p) => p.themes.includes(selectedTheme));

    return [...base].sort((a, b) => {
      const aSolved = progress.solvedPuzzleIds.includes(a.id) ? 1 : 0;
      const bSolved = progress.solvedPuzzleIds.includes(b.id) ? 1 : 0;
      if (aSolved !== bSolved) return aSolved - bSolved;
      return (
        Math.abs(a.rating - progress.puzzleRating) -
        Math.abs(b.rating - progress.puzzleRating)
      );
    });
  }, [selectedTheme, personalPuzzles, progress.puzzleRating, progress.solvedPuzzleIds]);

  const loadPuzzle = (pz: PuzzleItem) => {
    clearReplyTimer();
    seenIdsRef.current.add(pz.id);
    chessRef.current = new Chess(pz.fen);
    setActivePuzzle(pz);
    setFen(pz.fen);
    setPlyIndex(0);
    setLastMove(pz.setupMove ?? null);
    setStatus('playing');
    setHadMistake(false);
    setUsedHint(false);
    setRevealedSolution(false);
    setHintLevel(0);
    setWrongRefutation(null);
    setRefutingWrong(false);
    setRatingDelta(null);
  };

  useEffect(() => {
    if (puzzleMode === 'adaptive' && filteredPool.length > 0) {
      seenIdsRef.current.clear();
      loadPuzzle(filteredPool[0]);
    }
  }, [selectedTheme, puzzleMode]);

  useEffect(() => {
    let active = true;
    setLoadingDaily(true);
    void fetchDailyPuzzle().then((res) => {
      if (!active) return;
      setDailyInfo(res);
      setLoadingDaily(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const startNewStreak = () => {
    clearReplyTimer();
    const ladder = buildDifficultyLadder();
    setStreakQueue(ladder);
    setStreakCount(0);
    setStreakEnded(false);
    setPuzzleMode('streak');
    loadPuzzle(ladder[0]);
  };

  const startNewRush = () => {
    clearReplyTimer();
    const ladder = buildDifficultyLadder();
    rushSavedRef.current = false;
    setRushQueue(ladder);
    setRushIndex(0);
    setRushScore(0);
    setRushStrikes(0);
    setRushTimeLeft(RUSH_DURATION_SEC);
    setRushEnded(false);
    setPuzzleMode('rush');
    loadPuzzle(ladder[0]);
  };

  const pushSessionOutcome = (outcome: 'win' | 'loss') => {
    setSessionLog((prev) => [...prev.slice(-11), outcome]);
  };

  const applyAdaptivePenaltyOnce = () => {
    if (hadMistake) return;
    const lossDelta = computePuzzleRatingDelta(
      progress.puzzleRating,
      activePuzzle.rating,
      'loss',
    );
    setHadMistake(true);
    setRatingDelta(lossDelta);
    pushSessionOutcome('loss');
    onPuzzleResult(activePuzzle.id, activePuzzle.rating, 'loss');
  };

  const handleRevealSolution = () => {
    if (puzzleMode !== 'adaptive' || status === 'solved' || revealedSolution) return;
    applyAdaptivePenaltyOnce();
    setRevealedSolution(true);
    setHintLevel(3);
    setWrongRefutation(null);
    setStatus('wrong');
    playChessSound('wrong', settings.soundEnabled);
  };

  const userColor: PieceColor = useMemo(
    () => new Chess(activePuzzle.fen).turn(),
    [activePuzzle.fen],
  );

  const handlePuzzleMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (
      status === 'solved' ||
      revealedSolution ||
      (puzzleMode === 'streak' && streakEnded) ||
      (puzzleMode === 'rush' && (rushEnded || status === 'wrong'))
    ) {
      return false;
    }
    const expected = activePuzzle.movesUci[plyIndex];
    if (!expected) return false;

    const uci = `${from}${to}${promotion ?? ''}`;
    const c = chessRef.current;

    let isMateOverride = false;
    try {
      const probe = new Chess(c.fen());
      const pm = probe.move({ from, to, promotion });
      if (pm && probe.isCheckmate() && plyIndex === activePuzzle.movesUci.length - 1) {
        isMateOverride = true;
      }
    } catch {
      return false;
    }

    const matches =
      isMateOverride || uci === expected || (expected.length === 4 && uci.startsWith(expected));

    if (!matches) {
      setStatus('wrong');
      playChessSound('wrong', settings.soundEnabled);

      if (puzzleMode === 'streak') {
        setHadMistake(true);
        setStreakEnded(true);
        setHintLevel(3);
        onStreakRecord(streakCount);
        return false;
      }

      if (puzzleMode === 'rush') {
        const nextStrikes = rushStrikes + 1;
        setRushStrikes(nextStrikes);
        if (nextStrikes >= RUSH_MAX_STRIKES) {
          setRushEnded(true);
          setHintLevel(3);
          if (!rushSavedRef.current) {
            rushSavedRef.current = true;
            onRushRecord(rushScore);
          }
        } else {
          const nextIdx = rushIndex + 1;
          setRushIndex(nextIdx);
          clearReplyTimer();
          replyTimerRef.current = window.setTimeout(() => {
            replyTimerRef.current = null;
            loadPuzzle(rushQueue[nextIdx % rushQueue.length]);
          }, 420);
        }
        return false;
      }

      // Adaptive mode: deduct ELO once and run live refutation to explain WHY the wrong move fails
      applyAdaptivePenaltyOnce();
      refuteAbortRef.current?.abort();
      const ctrl = new AbortController();
      refuteAbortRef.current = ctrl;
      setRefutingWrong(true);
      const fenSnap = c.fen();
      void explainWrongPuzzleMove(fenSnap, uci, ctrl.signal).then((ref) => {
        if (ctrl.signal.aborted) return;
        setWrongRefutation(ref);
        setRefutingWrong(false);
      });
      return false;
    }

    const moved = c.move({ from, to, promotion });
    if (!moved) return false;

    setFen(c.fen());
    setLastMove({ from, to });
    setHintLevel(0);
    setWrongRefutation(null);
    setRefutingWrong(false);
    setStatus('playing');
    playChessSound(
      c.inCheck() ? 'check' : moved.captured ? 'capture' : 'move',
      settings.soundEnabled,
    );

    const nextIdx = plyIndex + 1;
    if (nextIdx >= activePuzzle.movesUci.length) {
      setPlyIndex(nextIdx);
      setStatus('solved');
      playChessSound('correct', settings.soundEnabled);

      if (puzzleMode === 'streak') {
        const nextStreak = streakCount + 1;
        setStreakCount(nextStreak);
        onStreakRecord(nextStreak);
        // Streak is unrated so it cannot inflate Adaptive puzzleRating without -ELO risk
        onPuzzleResult(activePuzzle.id, activePuzzle.rating, 'retry');
      } else if (puzzleMode === 'rush') {
        const nextScore = rushScore + 1;
        const nextRushIdx = rushIndex + 1;
        setRushScore(nextScore);
        setRushIndex(nextRushIdx);
        clearReplyTimer();
        replyTimerRef.current = window.setTimeout(() => {
          replyTimerRef.current = null;
          loadPuzzle(rushQueue[nextRushIdx % rushQueue.length]);
        }, 320);
      } else {
        const cleanWin = !hadMistake && !usedHint;
        if (cleanWin) {
          const winDelta = computePuzzleRatingDelta(
            progress.puzzleRating,
            activePuzzle.rating,
            'win',
          );
          setRatingDelta(winDelta);
          pushSessionOutcome('win');
          onPuzzleResult(activePuzzle.id, activePuzzle.rating, 'win');
        } else {
          if (!hadMistake) setRatingDelta(0);
          onPuzzleResult(activePuzzle.id, activePuzzle.rating, 'retry');
        }
      }
      return true;
    }

    setPlyIndex(nextIdx);
    const replyUci = activePuzzle.movesUci[nextIdx];
    clearReplyTimer();
    replyTimerRef.current = window.setTimeout(() => {
      replyTimerRef.current = null;
      if (chessRef.current.fen() !== c.fen()) return;
      const reply = chessRef.current.move({
        from: replyUci.slice(0, 2),
        to: replyUci.slice(2, 4),
        promotion: replyUci[4] as PieceSymbol | undefined,
      });
      if (reply) {
        setFen(chessRef.current.fen());
        setLastMove({ from: reply.from, to: reply.to });
        setPlyIndex(nextIdx + 1);
        playChessSound(reply.captured ? 'capture' : 'move', settings.soundEnabled);
      }
    }, 360);

    return true;
  };

  const nextPuzzle = () => {
    if (puzzleMode === 'streak') {
      const nextItem = streakQueue[streakCount % streakQueue.length];
      loadPuzzle(nextItem);
      return;
    }
    const { next, resetSeen } = pickNextAdaptivePuzzle(
      filteredPool,
      activePuzzle.id,
      progress.solvedPuzzleIds,
      seenIdsRef.current,
    );
    if (resetSeen) {
      seenIdsRef.current.clear();
      seenIdsRef.current.add(activePuzzle.id);
    }
    loadPuzzle(next ?? LOCAL_PUZZLES[0]);
  };

  const selectTheme = (theme: ThemeFilter) => {
    setSelectedTheme(theme);
    if (theme === selectedTheme && activePuzzle.source === 'lichess' && filteredPool[0]) {
      loadPuzzle(filteredPool[0]);
    }
  };

  const expectedNow = activePuzzle.movesUci[plyIndex];
  const activeHint = useMemo(() => {
    if (hintLevel === 0 || !expectedNow) return null;
    return getPuzzleProgressiveHint(fen, expectedNow, activePuzzle.themes, hintLevel);
  }, [activePuzzle.themes, expectedNow, fen, hintLevel]);

  const solutionExplanation = useMemo(
    () => explainPuzzleSolution(activePuzzle),
    [activePuzzle],
  );

  const boardArrows: BoardArrow[] = useMemo(() => {
    const out: BoardArrow[] = [];
    if (wrongRefutation?.arrows.length) out.push(...wrongRefutation.arrows);
    if (activeHint?.arrows.length) out.push(...activeHint.arrows);
    return out;
  }, [activeHint, wrongRefutation]);

  const hintSquares: string[] = activeHint?.hintSquares ?? [];

  const isEmptyPersonal =
    puzzleMode === 'adaptive' && selectedTheme === 'personal' && personalPuzzles.length === 0;

  return (
    <div className="mx-auto max-w-[1220px] space-y-5 p-4 pb-24 md:p-7">
      {/* Header + Mode Switcher + Daily Puzzle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            Puzzle Taktik
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
            {LOCAL_PUZZLES.length} puzzle nyata Lichess (CC0) teraudit Stockfish 19 + Puzzle Rush 3 Menit, Puzzle Streak, Blunder Pribadi, dan Daily Lichess.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-xl border border-[#3f3c37] bg-[#262522] p-1">
            <button
              type="button"
              onClick={() => {
                clearReplyTimer();
                if (puzzleMode === 'adaptive') {
                  if (activePuzzle.source === 'lichess' && filteredPool[0]) {
                    loadPuzzle(filteredPool[0]);
                  }
                } else {
                  setPuzzleMode('adaptive');
                }
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                puzzleMode === 'adaptive'
                  ? 'bg-[#81b64c] text-[#16220a]'
                  : 'text-[#c4c0b9] hover:text-white'
              }`}
            >
              Adaptif
            </button>
            <button
              type="button"
              onClick={startNewRush}
              className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                puzzleMode === 'rush'
                  ? 'bg-[#38bdf8] text-[#0c1e2e]'
                  : 'text-[#c4c0b9] hover:text-white'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              Rush 3m
            </button>
            <button
              type="button"
              onClick={startNewStreak}
              className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                puzzleMode === 'streak'
                  ? 'bg-amber-400 text-[#1c1406]'
                  : 'text-[#c4c0b9] hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Streak
            </button>
          </div>

          <div className="rounded-xl border border-[#3f3c37] bg-[#262522] px-4 py-2 text-right">
            <div className="text-[11px] font-bold text-[#b5b1a9]">
              {puzzleMode === 'streak'
                ? 'Rekor Streak'
                : puzzleMode === 'rush'
                  ? 'Rekor Rush'
                  : 'Rating Puzzle'}
            </div>
            {puzzleMode === 'streak' ? (
              <div className="font-mono-num flex items-center justify-end gap-1.5 text-lg font-extrabold text-amber-400">
                <Trophy className="h-4 w-4" />
                {progress.bestPuzzleStreak}
              </div>
            ) : puzzleMode === 'rush' ? (
              <div className="font-mono-num flex items-center justify-end gap-1.5 text-lg font-extrabold text-[#38bdf8]">
                <Trophy className="h-4 w-4" />
                {progress.bestPuzzleRush ?? 0}
              </div>
            ) : (
              <div className="font-mono-num text-lg font-extrabold text-white">
                {progress.puzzleRating}
                {ratingDelta !== null && (
                  <span
                    className={`ml-1.5 text-xs ${
                      ratingDelta > 0
                        ? 'text-[#95c95e]'
                        : ratingDelta < 0
                          ? 'text-rose-400'
                          : 'text-[#c4c0b9]'
                    }`}
                  >
                    {ratingDelta > 0 ? `+${ratingDelta}` : ratingDelta}
                  </span>
                )}
              </div>
            )}
          </div>

          {puzzleMode === 'adaptive' && (
            <button
              type="button"
              disabled={loadingDaily || !dailyInfo}
              onClick={() => dailyInfo && loadPuzzle(dailyInfo.puzzle)}
              className="btn-arena-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-amber-300 disabled:opacity-50"
            >
              {dailyInfo?.online ? (
                <Cloud className="h-4 w-4 text-[#38bdf8]" />
              ) : (
                <CloudOff className="h-4 w-4 text-amber-400" />
              )}
              {loadingDaily ? 'Memuat...' : dailyInfo?.online ? 'Daily Lichess' : 'Daily (Lokal)'}
            </button>
          )}
        </div>
      </div>

      <PuzzleModeBanners
        puzzleMode={puzzleMode}
        rushTimeLeft={rushTimeLeft}
        rushScore={rushScore}
        rushStrikes={rushStrikes}
        rushMaxStrikes={RUSH_MAX_STRIKES}
        rushEnded={rushEnded}
        onStartNewRush={startNewRush}
        streakCount={streakCount}
        streakEnded={streakEnded}
        onStartNewStreak={startNewStreak}
        dailyNotice={
          dailyInfo?.notice && activePuzzle.id === dailyInfo.puzzle.id
            ? dailyInfo.notice
            : undefined
        }
      />

      {/* Theme Filters (Adaptive Mode) */}
      {puzzleMode === 'adaptive' && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => selectTheme('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
              selectedTheme === 'all'
                ? 'bg-[#81b64c] text-[#16220a]'
                : 'border border-[#45413c] bg-[#262522] text-[#d2cec7] hover:bg-[#383531] hover:text-white'
            }`}
          >
            Semua ({LOCAL_PUZZLES.length})
          </button>
          <button
            type="button"
            onClick={() => selectTheme('personal')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
              selectedTheme === 'personal'
                ? 'bg-rose-400 text-[#1d0c10]'
                : 'border border-rose-400/40 bg-[#262522] text-rose-300 hover:bg-[#383531]'
            }`}
          >
            Dari Partai Kamu ({personalPuzzles.length})
          </button>
          {ALL_THEMES.map((theme) => (
            <button
              key={theme}
              type="button"
              onClick={() => selectTheme(theme)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                selectedTheme === theme
                  ? 'bg-[#81b64c] text-[#16220a]'
                  : 'border border-[#45413c] bg-[#262522] text-[#d2cec7] hover:bg-[#383531] hover:text-white'
              }`}
            >
              {PUZZLE_THEME_LABELS[theme]}
            </button>
          ))}
        </div>
      )}

      {isEmptyPersonal ? (
        <div className="arena-panel space-y-2 rounded-2xl p-10 text-center">
          <Puzzle className="mx-auto h-10 w-10 text-rose-400" />
          <h2 className="text-lg font-extrabold text-white">Belum Ada Puzzle dari Blunder Partaimu</h2>
          <p className="mx-auto max-w-md text-sm text-[#c4c0b9]">
            Mainkan partai vs Bot atau <strong className="text-white">Import PGN</strong> dari Chess.com/Lichess di menu <strong className="text-white">Game Review</strong>, lalu analisis partainya. Semua Blunder/Mistake-mu otomatis menjadi puzzle latihan di sini!
          </p>
        </div>
      ) : (
        /* Main Workspace */
        <div className="grid gap-5 lg:grid-cols-[minmax(0,540px)_1fr]">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-[#3f3c37] bg-[#262522] px-3.5 py-2.5 text-xs">
              <span className="font-extrabold text-white">
                <Puzzle className="mr-1.5 inline h-4 w-4 text-amber-400" />
                {activePuzzle.title}
              </span>
              <span className="font-mono-num rounded-lg bg-[#1f1e1b] px-2.5 py-0.5 font-extrabold text-amber-300">
                Rating {activePuzzle.rating}
              </span>
            </div>

            <ChessBoard
              fen={fen}
              orientation={userColor}
              theme={settings.boardTheme}
              interactive={
                status !== 'solved' &&
                !revealedSolution &&
                !(puzzleMode === 'streak' && streakEnded) &&
                !(puzzleMode === 'rush' && (rushEnded || status === 'wrong')) &&
                plyIndex % 2 === 0
              }
              allowedColor={userColor}
              lastMove={lastMove}
              arrows={boardArrows}
              hintSquares={hintSquares}
              badge={
                status === 'solved' && lastMove
                  ? { square: lastMove.to, classification: 'brilliant' }
                  : null
              }
              showCoordinates={settings.showCoordinates}
              allowArrows={settings.allowArrows}
              premoveEnabled={
                settings.allowPremove &&
                status !== 'solved' &&
                !revealedSolution &&
                !(puzzleMode === 'streak' && streakEnded) &&
                !(puzzleMode === 'rush' && (rushEnded || status === 'wrong'))
              }
              onMove={handlePuzzleMove}
            />
          </div>

          <div className="space-y-4">
            <CoachPanel
              thinking={refutingWrong}
              subtitle={
                puzzleMode === 'streak'
                  ? `Puzzle Streak #${streakCount + (status === 'solved' ? 0 : 1)}`
                  : puzzleMode === 'rush'
                    ? `Puzzle Rush • Skor ${rushScore}`
                    : activePuzzle.source === 'lichess'
                      ? 'Lichess Online'
                      : activePuzzle.source === 'personal'
                        ? 'Blunder Partaimu'
                        : 'Bank Lokal'
              }
              feedback={{
                headline:
                  status === 'solved'
                    ? puzzleMode === 'streak'
                      ? `Tepat! Streak ${streakCount} Berturut-turut!`
                      : puzzleMode === 'rush'
                        ? `Benar! Skor Rush ${rushScore}`
                        : ratingDelta && ratingDelta > 0
                          ? `Puzzle Terpecahkan! (+${ratingDelta} Rating)`
                          : 'Puzzle Terpecahkan!'
                    : revealedSolution
                      ? `Solusi Dibuka (${ratingDelta ?? 0} Rating)`
                      : status === 'wrong'
                        ? puzzleMode === 'streak'
                          ? 'Streak Terhenti — Pelajari Solusinya!'
                          : puzzleMode === 'rush'
                            ? rushEnded
                              ? 'Rush Selesai (3 Salah) — Pelajari Solusinya!'
                              : `Salah! (${rushStrikes}/${RUSH_MAX_STRIKES}) Lanjut cepat...`
                            : wrongRefutation
                              ? `${wrongRefutation.headline}${ratingDelta && ratingDelta < 0 ? ` (${ratingDelta})` : ''}`
                              : `Langkah Kurang Tepat${ratingDelta && ratingDelta < 0 ? ` (${ratingDelta} Rating)` : ''} — Coba Lagi!`
                        : `Giliran ${userColor === 'w' ? 'Putih' : 'Hitam'} — Temukan Taktik Terbaik!`,
                explanation:
                  status === 'solved' ||
                  revealedSolution ||
                  (puzzleMode === 'streak' && streakEnded) ||
                  (puzzleMode === 'rush' && rushEnded)
                    ? solutionExplanation
                    : status === 'wrong' && wrongRefutation
                      ? wrongRefutation.explanation
                      : status === 'wrong'
                        ? 'Cek lagi langkah pemaksa: Skak (Check), Makan Bidak (Capture), atau Ancaman Langsung (Threat).'
                        : puzzleMode === 'rush'
                          ? 'Cari taktik tercepat! Salah 3 kali atau waktu habis menghentikan Rush.'
                          : puzzleMode === 'streak'
                            ? 'Cari urutan langkah taktis paling kuat tanpa hint untuk menjaga streak tetap hidup!'
                            : `Fokus pada pola ${activePuzzle.themes.map((t) => PUZZLE_THEME_LABELS[t]).join(', ')}. Gunakan Hint bertahap jika butuh petunjuk ide tanpa langsung melihat jawaban.`,
                bestIdea:
                  activeHint &&
                  status !== 'solved' &&
                  !revealedSolution &&
                  !(puzzleMode === 'streak' && streakEnded) &&
                  !(puzzleMode === 'rush' && rushEnded)
                    ? `Hint ${activeHint.level}/3: ${activeHint.text}`
                    : undefined,
                arrows: [],
                motifTags: activePuzzle.themes.map((t) => PUZZLE_THEME_LABELS[t]),
                classification:
                  status === 'solved'
                    ? 'brilliant'
                    : status === 'wrong' || revealedSolution
                      ? 'mistake'
                      : undefined,
              }}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {puzzleMode === 'rush' ? (
                    rushEnded ? (
                      <button
                        type="button"
                        onClick={startNewRush}
                        className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                      >
                        <Zap className="h-4 w-4" />
                        Mulai Rush Baru
                      </button>
                    ) : (
                      <span className="text-xs text-[#b5b1a9]">
                        Otomatis lanjut ke puzzle berikutnya setiap benar/salah.
                      </span>
                    )
                  ) : puzzleMode === 'streak' ? (
                    streakEnded ? (
                      <button
                        type="button"
                        onClick={startNewStreak}
                        className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                      >
                        <Flame className="h-4 w-4" />
                        Mulai Streak Baru
                      </button>
                    ) : status === 'solved' ? (
                      <button
                        type="button"
                        onClick={nextPuzzle}
                        className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                      >
                        <Sparkles className="h-4 w-4" />
                        Lanjut Streak #{streakCount + 1} →
                      </button>
                    ) : (
                      <span className="text-xs text-[#b5b1a9]">
                        Hint dinonaktifkan pada mode Puzzle Streak.
                      </span>
                    )
                  ) : status !== 'solved' && !revealedSolution ? (
                    <>
                      <button
                        type="button"
                        disabled={hintLevel >= 3}
                        onClick={() => {
                          setUsedHint(true);
                          setHintLevel((lvl) => Math.min(3, lvl + 1) as 0 | 1 | 2 | 3);
                        }}
                        className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-50"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        {hintLevel === 0
                          ? 'Hint 1: Ide'
                          : hintLevel === 1
                            ? 'Hint 2: Bidak'
                            : hintLevel === 2
                              ? 'Hint 3: Panah'
                              : 'Hint Penuh'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRevealSolution}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-extrabold text-rose-300 transition hover:bg-rose-500/25"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Lihat Solusi
                      </button>
                      <button
                        type="button"
                        onClick={() => loadPuzzle(activePuzzle)}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={nextPuzzle}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        Lewati
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={nextPuzzle}
                        className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold"
                      >
                        <Sparkles className="h-4 w-4" />
                        Puzzle Berikutnya →
                      </button>
                      {onOpenInAnalysis && (
                        <button
                          type="button"
                          onClick={() => onOpenInAnalysis(activePuzzle.fen)}
                          className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#7dd3fc]"
                        >
                          <Cpu className="h-3.5 w-3.5" />
                          Uji di Analisis Bebas
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Compact Session History Strip (Adaptive Mode) */}
                {puzzleMode === 'adaptive' && sessionLog.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="mr-1 text-[11px] font-bold text-[#b5b1a9]">Sesi ini:</span>
                    {sessionLog.map((res, idx) => (
                      <span
                        key={idx}
                        aria-label={res === 'win' ? 'Benar' : 'Salah'}
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-md ${
                          res === 'win'
                            ? 'bg-[#81b64c]/25 text-[#95c95e]'
                            : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {res === 'win' ? (
                          <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                        ) : (
                          <X className="h-3.5 w-3.5 stroke-[2.75]" />
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </CoachPanel>

            {puzzleMode === 'adaptive' && (
              <PuzzleListCard
                puzzles={filteredPool}
                activePuzzleId={activePuzzle.id}
                solvedPuzzleIds={progress.solvedPuzzleIds}
                totalSolvedCount={progress.puzzlesSolved}
                onSelect={loadPuzzle}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
