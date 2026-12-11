import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Flame,
  Lightbulb,
  Puzzle,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { BoardArrow, PieceColor, PuzzleItem, PuzzleTheme, UserProgress, UserSettings } from '../types/chess';
import { LOCAL_PUZZLES, PUZZLE_THEME_LABELS } from '../data/puzzles';
import { fetchDailyPuzzle } from '../services/lichessPuzzle';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { playChessSound } from '../utils/sound';

interface PuzzlesPageProps {
  progress: UserProgress;
  settings: UserSettings;
  initialTheme?: PuzzleTheme | 'all' | null;
  onClearInitialTheme?: () => void;
  onPuzzleResult: (puzzleId: string, puzzleRating: number, solvedCleanly: boolean) => void;
  onStreakRecord: (streakCount: number) => void;
}

const ALL_THEMES = Object.keys(PUZZLE_THEME_LABELS) as PuzzleTheme[];

function buildStreakLadder(): PuzzleItem[] {
  // Ascending difficulty ladder with light jitter inside rating bands so every streak run feels fresh
  return [...LOCAL_PUZZLES].sort(
    (a, b) => a.rating - b.rating + (Math.random() - 0.5) * 140,
  );
}

export function PuzzlesPage({
  progress,
  settings,
  initialTheme = null,
  onClearInitialTheme,
  onPuzzleResult,
  onStreakRecord,
}: PuzzlesPageProps) {
  const [puzzleMode, setPuzzleMode] = useState<'adaptive' | 'streak'>('adaptive');
  const [selectedTheme, setSelectedTheme] = useState<PuzzleTheme | 'all'>(initialTheme ?? 'all');
  const [dailyInfo, setDailyInfo] = useState<{ puzzle: PuzzleItem; online: boolean; notice?: string } | null>(null);
  const [loadingDaily, setLoadingDaily] = useState(false);

  // Puzzle Streak state
  const [streakQueue, setStreakQueue] = useState<PuzzleItem[]>(() => buildStreakLadder());
  const [streakCount, setStreakCount] = useState(0);
  const [streakEnded, setStreakEnded] = useState(false);

  const [activePuzzle, setActivePuzzle] = useState<PuzzleItem>(() => LOCAL_PUZZLES[0]);
  const [fen, setFen] = useState(() => LOCAL_PUZZLES[0].fen);
  const [plyIndex, setPlyIndex] = useState(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [hadMistake, setHadMistake] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);

  const chessRef = useRef<Chess>(new Chess(LOCAL_PUZZLES[0].fen));

  useEffect(() => {
    if (initialTheme) {
      setPuzzleMode('adaptive');
      setSelectedTheme(initialTheme);
      onClearInitialTheme?.();
    }
  }, [initialTheme, onClearInitialTheme]);

  const filteredPool = useMemo(() => {
    const base =
      selectedTheme === 'all'
        ? LOCAL_PUZZLES
        : LOCAL_PUZZLES.filter((p) => p.themes.includes(selectedTheme));
    return [...base].sort((a, b) => {
      const aSolved = progress.solvedPuzzleIds.includes(a.id) ? 1 : 0;
      const bSolved = progress.solvedPuzzleIds.includes(b.id) ? 1 : 0;
      if (aSolved !== bSolved) return aSolved - bSolved;
      return Math.abs(a.rating - progress.puzzleRating) - Math.abs(b.rating - progress.puzzleRating);
    });
  }, [selectedTheme, progress.puzzleRating, progress.solvedPuzzleIds]);

  const loadPuzzle = (pz: PuzzleItem) => {
    chessRef.current = new Chess(pz.fen);
    setActivePuzzle(pz);
    setFen(pz.fen);
    setPlyIndex(0);
    setLastMove(null);
    setStatus('playing');
    setHadMistake(false);
    setShowHint(false);
    setRatingDelta(null);
  };

  useEffect(() => {
    if (puzzleMode === 'adaptive' && filteredPool.length > 0 && activePuzzle.source === 'local') {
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
    const ladder = buildStreakLadder();
    setStreakQueue(ladder);
    setStreakCount(0);
    setStreakEnded(false);
    setPuzzleMode('streak');
    loadPuzzle(ladder[0]);
  };

  const userColor: PieceColor = useMemo(() => new Chess(activePuzzle.fen).turn(), [activePuzzle.fen]);

  const handlePuzzleMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (status === 'solved' || (puzzleMode === 'streak' && streakEnded)) return false;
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
      setHadMistake(true);
      playChessSound('wrong', settings.soundEnabled);
      if (puzzleMode === 'streak') {
        setStreakEnded(true);
        setShowHint(true);
        onStreakRecord(streakCount);
      }
      return false;
    }

    const moved = c.move({ from, to, promotion });
    if (!moved) return false;

    setFen(c.fen());
    setLastMove({ from, to });
    setShowHint(false);
    setStatus('playing');
    playChessSound(c.inCheck() ? 'check' : moved.captured ? 'capture' : 'move', settings.soundEnabled);

    const nextIdx = plyIndex + 1;
    if (nextIdx >= activePuzzle.movesUci.length) {
      setPlyIndex(nextIdx);
      setStatus('solved');
      playChessSound('correct', settings.soundEnabled);

      if (puzzleMode === 'streak') {
        const nextStreak = streakCount + 1;
        setStreakCount(nextStreak);
        onStreakRecord(nextStreak);
        onPuzzleResult(activePuzzle.id, activePuzzle.rating, true);
      } else {
        const solvedCleanly = !hadMistake;
        const expectedProb = 1 / (1 + Math.pow(10, (activePuzzle.rating - progress.puzzleRating) / 400));
        const delta = Math.round(24 * ((solvedCleanly ? 1 : 0.35) - expectedProb));
        setRatingDelta(delta);
        onPuzzleResult(activePuzzle.id, activePuzzle.rating, solvedCleanly);
      }
      return true;
    }

    setPlyIndex(nextIdx);
    const replyUci = activePuzzle.movesUci[nextIdx];
    window.setTimeout(() => {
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
    const idx = filteredPool.findIndex((p) => p.id === activePuzzle.id);
    const candidate = filteredPool[(idx + 1) % filteredPool.length] ?? LOCAL_PUZZLES[0];
    loadPuzzle(candidate);
  };

  const expectedNow = activePuzzle.movesUci[plyIndex];
  const hintArrows: BoardArrow[] =
    showHint && expectedNow
      ? [{ from: expectedNow.slice(0, 2), to: expectedNow.slice(2, 4), color: 'green' }]
      : [];

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-20 md:p-6">
      {/* Header + Mode Switcher + Daily Puzzle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#f0ece4]">Puzzle Taktik</h1>
          <p className="mt-1 text-sm text-[#a6a29a]">
            {LOCAL_PUZZLES.length} puzzle lokal teraudit Stockfish 19 (600–2100 ELO), mode Puzzle Streak, dan Daily Puzzle Lichess.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#262421] p-1 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => {
                setPuzzleMode('adaptive');
                if (filteredPool[0]) loadPuzzle(filteredPool[0]);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                puzzleMode === 'adaptive' ? 'bg-[#81b64c] text-[#161512]' : 'text-[#c7c2b8]'
              }`}
            >
              Latihan Adaptif
            </button>
            <button
              type="button"
              onClick={startNewStreak}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                puzzleMode === 'streak' ? 'bg-amber-500 text-[#161512]' : 'text-[#c7c2b8]'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Puzzle Streak
            </button>
          </div>

          <div className="rounded-xl bg-[#262421] px-3.5 py-2 text-right ring-1 ring-white/10">
            <div className="text-[10px] uppercase tracking-wider text-[#a6a29a]">
              {puzzleMode === 'streak' ? 'Rekor Streak' : 'Rating Puzzle'}
            </div>
            {puzzleMode === 'streak' ? (
              <div className="flex items-center justify-end gap-1.5 text-lg font-black text-amber-400">
                <Trophy className="h-4 w-4" />
                {progress.bestPuzzleStreak}
              </div>
            ) : (
              <div className="text-lg font-black text-purple-300">
                {progress.puzzleRating}
                {ratingDelta !== null && (
                  <span className={`ml-1.5 text-xs ${ratingDelta >= 0 ? 'text-[#95c95e]' : 'text-red-400'}`}>
                    {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta}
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
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              {dailyInfo?.online ? <Cloud className="h-4 w-4 text-sky-400" /> : <CloudOff className="h-4 w-4 text-amber-400" />}
              {loadingDaily ? 'Memuat...' : dailyInfo?.online ? 'Daily Lichess' : 'Daily (Lokal)'}
            </button>
          )}
        </div>
      </div>

      {/* Puzzle Streak Banner */}
      {puzzleMode === 'streak' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
            streakEnded
              ? 'border-red-500/40 bg-red-500/10'
              : 'border-amber-400/40 bg-amber-500/10'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#f0ece4]">
                {streakEnded
                  ? `Streak Berakhir di ${streakCount} Puzzle!`
                  : `Puzzle Streak Aktif: ${streakCount} Berturut-turut`}
              </div>
              <div className="text-xs text-[#c7c2b8]">
                {streakEnded
                  ? 'Satu kesalahan menghentikan streak. Pelajari solusi hijau di papan lalu coba pecahkan rekormu!'
                  : 'Tingkat kesulitan terus naik setiap berhasil. Jangan sampai salah langkah (survival 1 nyawa)!'}
              </div>
            </div>
          </div>
          {streakEnded && (
            <button
              type="button"
              onClick={startNewStreak}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-[#161512] hover:bg-amber-400"
            >
              Mulai Streak Baru
            </button>
          )}
        </div>
      )}

      {dailyInfo?.notice && activePuzzle.id === dailyInfo.puzzle.id && (
        <div className="rounded-lg border border-white/10 bg-[#262421] px-3.5 py-2 text-xs text-[#b8b3a8]">
          {dailyInfo.notice}
        </div>
      )}

      {/* Theme Filters (Adaptive Mode) */}
      {puzzleMode === 'adaptive' && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedTheme('all')}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              selectedTheme === 'all'
                ? 'bg-[#81b64c] text-[#161512]'
                : 'bg-[#262421] text-[#c7c2b8] ring-1 ring-white/10 hover:bg-[#312e2b]'
            }`}
          >
            Semua ({LOCAL_PUZZLES.length})
          </button>
          {ALL_THEMES.map((theme) => (
            <button
              key={theme}
              type="button"
              onClick={() => setSelectedTheme(theme)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                selectedTheme === theme
                  ? 'bg-[#81b64c] text-[#161512]'
                  : 'bg-[#262421] text-[#c7c2b8] ring-1 ring-white/10 hover:bg-[#312e2b]'
              }`}
            >
              {PUZZLE_THEME_LABELS[theme]}
            </button>
          ))}
        </div>
      )}

      {/* Main Workspace */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,540px)_1fr]">
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-lg bg-[#262421] px-3.5 py-2 text-xs ring-1 ring-white/10">
            <span className="font-bold text-[#f0ece4]">
              <Puzzle className="mr-1.5 inline h-4 w-4 text-purple-400" />
              {activePuzzle.title}
            </span>
            <span className="rounded bg-[#161512] px-2 py-0.5 font-mono font-bold text-amber-300">
              Rating {activePuzzle.rating}
            </span>
          </div>

          <ChessBoard
            fen={fen}
            orientation={userColor}
            theme={settings.boardTheme}
            interactive={status !== 'solved' && !(puzzleMode === 'streak' && streakEnded) && plyIndex % 2 === 0}
            allowedColor={userColor}
            lastMove={lastMove}
            arrows={hintArrows}
            hintSquares={showHint && expectedNow ? [expectedNow.slice(0, 2)] : []}
            badge={
              status === 'solved' && lastMove
                ? { square: lastMove.to, classification: 'brilliant' }
                : null
            }
            showCoordinates={settings.showCoordinates}
            onMove={handlePuzzleMove}
          />
        </div>

        <div className="space-y-4">
          <CoachPanel
            subtitle={
              puzzleMode === 'streak'
                ? `Puzzle Streak #${streakCount + (status === 'solved' ? 0 : 1)}`
                : activePuzzle.source === 'lichess'
                  ? 'Lichess Online'
                  : 'Bank Lokal'
            }
            feedback={{
              headline:
                status === 'solved'
                  ? puzzleMode === 'streak'
                    ? `Tepat! Streak ${streakCount} Berturut-turut!`
                    : 'Puzzle Terpecahkan!'
                  : status === 'wrong'
                    ? puzzleMode === 'streak'
                      ? 'Streak Terhenti — Lihat Solusinya!'
                      : 'Langkah Kurang Tepat — Coba Lagi!'
                    : `Giliran ${userColor === 'w' ? 'Putih' : 'Hitam'} — Temukan Taktik Terbaik!`,
              explanation:
                status === 'solved' || (puzzleMode === 'streak' && streakEnded)
                  ? activePuzzle.explanation
                  : status === 'wrong'
                    ? 'Cek lagi langkah pemaksa: Skak (Check), Makan Bidak (Capture), atau Ancaman Langsung (Threat).'
                    : puzzleMode === 'streak'
                      ? 'Cari urutan langkah taktis paling kuat tanpa hint untuk menjaga streak tetap hidup!'
                      : `Fokus pada tema ${activePuzzle.themes.map((t) => PUZZLE_THEME_LABELS[t]).join(', ')}. Cari urutan langkah paling mematikan!`,
              bestIdea:
                showHint && status !== 'solved' && !(puzzleMode === 'streak' && streakEnded)
                  ? `Hint Coach: ${activePuzzle.hint}`
                  : undefined,
              arrows: [],
              motifTags: activePuzzle.themes.map((t) => PUZZLE_THEME_LABELS[t]),
              classification: status === 'solved' ? 'brilliant' : status === 'wrong' ? 'mistake' : undefined,
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {puzzleMode === 'streak' ? (
                streakEnded ? (
                  <button
                    type="button"
                    onClick={startNewStreak}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-[#161512] hover:bg-amber-400"
                  >
                    <Flame className="h-4 w-4" />
                    Mulai Streak Baru
                  </button>
                ) : status === 'solved' ? (
                  <button
                    type="button"
                    onClick={nextPuzzle}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                  >
                    <Sparkles className="h-4 w-4" />
                    Lanjut Streak #{streakCount + 1} →
                  </button>
                ) : (
                  <span className="text-[11px] text-[#9c978d]">
                    Hint dinonaktifkan pada mode Puzzle Streak.
                  </span>
                )
              ) : status !== 'solved' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    Minta Hint
                  </button>
                  <button
                    type="button"
                    onClick={() => loadPuzzle(activePuzzle)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3 py-2 text-xs font-semibold text-[#d6d1c7] hover:bg-[#413d38]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={nextPuzzle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                >
                  <Sparkles className="h-4 w-4" />
                  Puzzle Berikutnya →
                </button>
              )}
            </div>
          </CoachPanel>

          {/* Compact Puzzle Selector List (Adaptive Mode) */}
          {puzzleMode === 'adaptive' && (
            <div className="rounded-xl border border-white/10 bg-[#262421] p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
                <span>Daftar Puzzle ({filteredPool.length})</span>
                <span>Selesai: {progress.puzzlesSolved}</span>
              </div>
              <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
                {filteredPool.slice(0, 30).map((pz) => {
                  const isCur = pz.id === activePuzzle.id;
                  const isDone = progress.solvedPuzzleIds.includes(pz.id);
                  return (
                    <button
                      key={pz.id}
                      type="button"
                      onClick={() => loadPuzzle(pz)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                        isCur
                          ? 'bg-[#81b64c]/20 font-bold text-[#f0ece4] ring-1 ring-[#81b64c]/50'
                          : 'bg-[#1c1a17] text-[#c7c2b8] hover:bg-white/5'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#95c95e]" />}
                        <span className="truncate">{pz.title}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[11px] text-[#9c978d]">{pz.rating}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
