import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Lightbulb,
  Puzzle,
  RotateCcw,
  Sparkles,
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
  onPuzzleResult: (puzzleId: string, puzzleRating: number, solvedCleanly: boolean) => void;
}

const ALL_THEMES = Object.keys(PUZZLE_THEME_LABELS) as PuzzleTheme[];

export function PuzzlesPage({ progress, settings, onPuzzleResult }: PuzzlesPageProps) {
  const [selectedTheme, setSelectedTheme] = useState<PuzzleTheme | 'all'>('all');
  const [dailyInfo, setDailyInfo] = useState<{ puzzle: PuzzleItem; online: boolean; notice?: string } | null>(null);
  const [loadingDaily, setLoadingDaily] = useState(false);

  const [activePuzzle, setActivePuzzle] = useState<PuzzleItem>(() => LOCAL_PUZZLES[0]);
  const [fen, setFen] = useState(() => LOCAL_PUZZLES[0].fen);
  const [plyIndex, setPlyIndex] = useState(0); // index inside movesUci (even = player's turn)
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [hadMistake, setHadMistake] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);

  const chessRef = useRef<Chess>(new Chess(LOCAL_PUZZLES[0].fen));

  const filteredPool = useMemo(() => {
    const base =
      selectedTheme === 'all'
        ? LOCAL_PUZZLES
        : LOCAL_PUZZLES.filter((p) => p.themes.includes(selectedTheme));
    // Sort closest to user's puzzle rating, prioritizing unsolved puzzles first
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

  // Load closest puzzle when theme changes
  useEffect(() => {
    if (filteredPool.length > 0 && activePuzzle.source === 'local') {
      loadPuzzle(filteredPool[0]);
    }
  }, [selectedTheme]);

  // Fetch Lichess Daily Puzzle once in background (graceful offline fallback)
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

  const userColor: PieceColor = useMemo(() => new Chess(activePuzzle.fen).turn(), [activePuzzle.fen]);

  const handlePuzzleMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (status === 'solved') return false;
    const expected = activePuzzle.movesUci[plyIndex];
    if (!expected) return false;

    const uci = `${from}${to}${promotion ?? ''}`;
    const c = chessRef.current;

    // Also accept ANY legal immediate checkmate if this is the final move of a mate puzzle!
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
      const solvedCleanly = !hadMistake;
      const expectedProb = 1 / (1 + Math.pow(10, (activePuzzle.rating - progress.puzzleRating) / 400));
      const delta = Math.round(24 * ((solvedCleanly ? 1 : 0.35) - expectedProb));
      setRatingDelta(delta);
      onPuzzleResult(activePuzzle.id, activePuzzle.rating, solvedCleanly);
      return true;
    }

    // Auto-play opponent's forced reply after short delay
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
      {/* Header + Daily Puzzle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#f0ece4]">Puzzle Taktik</h1>
          <p className="mt-1 text-sm text-[#a6a29a]">
            Asah insting taktik (45 puzzle lokal terkurasi 600–2000 ELO + Daily Puzzle Lichess).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl bg-[#262421] px-4 py-2 text-right ring-1 ring-white/10">
            <div className="text-[10px] uppercase tracking-wider text-[#a6a29a]">Rating Puzzle</div>
            <div className="text-lg font-black text-purple-300">
              {progress.puzzleRating}
              {ratingDelta !== null && (
                <span className={`ml-1.5 text-xs ${ratingDelta >= 0 ? 'text-[#95c95e]' : 'text-red-400'}`}>
                  {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={loadingDaily || !dailyInfo}
            onClick={() => dailyInfo && loadPuzzle(dailyInfo.puzzle)}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            {dailyInfo?.online ? <Cloud className="h-4 w-4 text-sky-400" /> : <CloudOff className="h-4 w-4 text-amber-400" />}
            {loadingDaily ? 'Memuat Daily Puzzle...' : dailyInfo?.online ? 'Daily Puzzle (Lichess Online)' : 'Daily Puzzle (Lokal)'}
          </button>
        </div>
      </div>

      {dailyInfo?.notice && activePuzzle.id === dailyInfo.puzzle.id && (
        <div className="rounded-lg border border-white/10 bg-[#262421] px-3.5 py-2 text-xs text-[#b8b3a8]">
          {dailyInfo.notice}
        </div>
      )}

      {/* Theme Filters */}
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
            interactive={status !== 'solved' && plyIndex % 2 === 0}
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
            subtitle={activePuzzle.source === 'lichess' ? 'Lichess Online' : 'Bank Lokal'}
            feedback={{
              headline:
                status === 'solved'
                  ? 'Puzzle Terpecahkan!'
                  : status === 'wrong'
                    ? 'Langkah Kurang Tepat — Coba Lagi!'
                    : `Giliran ${userColor === 'w' ? 'Putih' : 'Hitam'} — Temukan Taktik Terbaik!`,
              explanation:
                status === 'solved'
                  ? activePuzzle.explanation
                  : status === 'wrong'
                    ? 'Cek lagi langkah pemaksa: Skak (Check), Makan Bidak (Capture), atau Ancaman Langsung (Threat).'
                    : `Fokus pada tema ${activePuzzle.themes.map((t) => PUZZLE_THEME_LABELS[t]).join(', ')}. Cari urutan langkah paling mematikan!`,
              bestIdea: showHint && status !== 'solved' ? `Hint Coach: ${activePuzzle.hint}` : undefined,
              arrows: [],
              motifTags: activePuzzle.themes.map((t) => PUZZLE_THEME_LABELS[t]),
              classification: status === 'solved' ? 'brilliant' : status === 'wrong' ? 'mistake' : undefined,
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {status !== 'solved' ? (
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

          {/* Compact Puzzle Selector List */}
          <div className="rounded-xl border border-white/10 bg-[#262421] p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
              <span>Daftar Puzzle ({filteredPool.length})</span>
              <span>Selesai: {progress.puzzlesSolved}</span>
            </div>
            <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
              {filteredPool.slice(0, 20).map((pz) => {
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
        </div>
      </div>
    </div>
  );
}
