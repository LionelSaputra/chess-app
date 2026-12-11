import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  RefreshCw,
  RotateCcw,
  SearchCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  BoardArrow,
  CoachFeedback,
  EngineScore,
  GameReviewData,
  MoveClassification,
  NavTab,
  PieceColor,
  PlyAnalysis,
  PuzzleTheme,
  SavedGame,
  UserSettings,
} from '../types/chess';
import { ChessBoard } from '../components/ChessBoard';
import { EvalBar } from '../components/EvalBar';
import { EvalChart } from '../components/EvalChart';
import { CoachPanel } from '../components/CoachPanel';
import { AiCoachBox } from '../components/AiCoachBox';
import { PersonalInsightsCard } from '../components/PersonalInsightsCard';
import { explainMove } from '../engine/coachEngine';
import { reviewSavedGame, type ReviewProgress } from '../engine/gameReviewer';
import { CLASSIFICATION_META, classifyMove } from '../engine/moveClassifier';
import { stockfishService } from '../engine/stockfishWorker';
import { playChessSound } from '../utils/sound';

interface GameReviewPageProps {
  games: SavedGame[];
  initialGameId: string | null;
  settings: UserSettings;
  onSaveReview: (gameId: string, review: GameReviewData) => Promise<void>;
  onSaveDemoGame: (demo: SavedGame) => Promise<void>;
  onDeleteGame: (gameId: string) => Promise<void>;
  onClearInitialId: () => void;
  onOpenSettings: () => void;
  onNavigate: (tab: NavTab, puzzleTheme?: PuzzleTheme) => void;
}

const SUMMARY_CATS: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

function createDemoBotGame(): SavedGame {
  // Classic short Italian-style game with an instructional mistake & knight fork blunder for instant demo review
  const ucis = [
    'e2e4', 'e7e5',
    'g1f3', 'b8c6',
    'f1c4', 'f8c5',
    'c2c3', 'g8f6',
    'd2d4', 'e5d4',
    'c3d4', 'c5b4',
    'b1c3', 'f6e4',
    'e1g1', 'e4c3',
    'b2c3', 'b4c3',
    'd1b3', 'c3a1',
  ];
  const c = new Chess();
  const sans: string[] = [];
  for (const u of ucis) {
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
    if (m) sans.push(m.san);
  }
  return {
    id: `demo_${Date.now()}`,
    createdAt: Date.now(),
    botId: 'raka-1100',
    botName: 'Raka (Demo)',
    botElo: 1100,
    userColor: 'w',
    mode: 'challenge',
    result: 'loss',
    termination: 'Partai Contoh Review',
    movesUci: ucis,
    movesSan: sans,
    finalFen: c.fen(),
  };
}

export function GameReviewPage({
  games,
  initialGameId,
  settings,
  onSaveReview,
  onSaveDemoGame,
  onDeleteGame,
  onClearInitialId,
  onOpenSettings,
  onNavigate,
}: GameReviewPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialGameId);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState<ReviewProgress | null>(null);
  const [activePly, setActivePly] = useState(0); // 0 = start pos, 1..N = after ply
  const [orientation, setOrientation] = useState<PieceColor>('w');

  // Interactive sub-modes on top of the immutable mainline review:
  // 1) "Show Moves" (PV walkthrough)
  const [showPvIndex, setShowPvIndex] = useState<number | null>(null);
  // 2) "What-If" free sideline exploration (both sides movable, full undo stack, auto best-reply helper)
  const [whatIfState, setWhatIfState] = useState<{
    anchorPly: number;
    label: string;
    history: {
      fen: string;
      san?: string;
      lastMove: { from: string; to: string } | null;
      score: EngineScore;
      feedback: CoachFeedback | null;
      bestReplyUci?: string;
    }[];
    thinking: boolean;
  } | null>(null);
  // 3) "Retry Mistakes" drill
  const [retryMode, setRetryMode] = useState<{
    mistakeIndices: number[];
    cursor: number;
    solved: number;
    status: 'asking' | 'wrong' | 'correct';
    hintShown: boolean;
    message: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const whatIfAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (initialGameId) {
      setSelectedId(initialGameId);
      onClearInitialId();
    }
  }, [initialGameId, onClearInitialId]);

  const selectedGame = useMemo(
    () => games.find((g) => g.id === selectedId) ?? null,
    [games, selectedId],
  );

  // Start analysis automatically when opening an unreviewed game
  useEffect(() => {
    setShowPvIndex(null);
    setWhatIfState(null);
    setRetryMode(null);

    if (!selectedGame) return;
    setOrientation(selectedGame.userColor);
    setActivePly(selectedGame.review ? 1 : 0);

    if (!selectedGame.review) {
      void runAnalysis(selectedGame);
    }
    return () => {
      abortRef.current?.abort();
      whatIfAbortRef.current?.abort();
    };
  }, [selectedGame?.id]);

  const runAnalysis = async (game: SavedGame) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setAnalyzing(true);
    setProgress({ current: 0, total: game.movesUci.length + 1, phase: 'evaluating' });

    try {
      const review = await reviewSavedGame(game, (p) => setProgress(p), ctrl.signal);
      if (ctrl.signal.aborted) return;
      await onSaveReview(game.id, review);
      setActivePly(review.plies.length > 0 ? 1 : 0);
      setAnalyzing(false);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setAnalyzing(false);
      }
    }
  };

  const review = selectedGame?.review ?? null;
  const currentPlyData: PlyAnalysis | null =
    review && activePly > 0 ? review.plies[activePly - 1] ?? null : null;

  // Keyboard navigation (Left / Right) when not in Retry Mistakes
  useEffect(() => {
    if (!review || retryMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        exitSubModes();
        setActivePly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        exitSubModes();
        setActivePly((p) => Math.min(review.plies.length, p + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [review, retryMode]);

  const exitSubModes = () => {
    whatIfAbortRef.current?.abort();
    setShowPvIndex(null);
    setWhatIfState(null);
  };

  // Compute displayed FEN, lastMove, arrows, badge, evalScore based on active mode
  const displayView = useMemo(() => {
    const startFen = new Chess().fen();

    // Mode A: Retry Mistakes drill
    if (retryMode && review) {
      const plyIdx = retryMode.mistakeIndices[retryMode.cursor];
      const item = review.plies[plyIdx];
      const arrows: BoardArrow[] = [];
      const hintSquares: string[] = [];
      if (retryMode.hintShown && item?.bestMoveUci) {
        hintSquares.push(item.bestMoveUci.slice(0, 2));
        arrows.push({ from: item.bestMoveUci.slice(0, 2), to: item.bestMoveUci.slice(2, 4), color: 'green' });
      }
      if (retryMode.status === 'correct' && item?.bestMoveUci) {
        const c = new Chess(item.fenBefore);
        try {
          c.move({
            from: item.bestMoveUci.slice(0, 2),
            to: item.bestMoveUci.slice(2, 4),
            promotion: item.bestMoveUci[4] as PieceSymbol | undefined,
          });
        } catch {
          // ignore
        }
        return {
          fen: c.fen(),
          lastMove: { from: item.bestMoveUci.slice(0, 2), to: item.bestMoveUci.slice(2, 4) },
          arrows,
          hintSquares: [],
          badge: { square: item.bestMoveUci.slice(2, 4), classification: 'best' as MoveClassification },
          score: item.evalBefore,
          interactive: false,
          allowedColor: item.color,
        };
      }
      return {
        fen: item?.fenBefore ?? startFen,
        lastMove: null,
        arrows,
        hintSquares,
        badge: null,
        score: item?.evalBefore ?? { type: 'cp' as const, value: 0 },
        interactive: true,
        allowedColor: item?.color ?? ('w' as PieceColor),
      };
    }

    // Mode B: What-If Free Exploration (always allows moving BOTH sides!)
    if (whatIfState) {
      const top = whatIfState.history[whatIfState.history.length - 1];
      const replyArrow: BoardArrow[] =
        top.bestReplyUci && top.bestReplyUci.length >= 4 && (!top.feedback || top.feedback.arrows.length === 0)
          ? [{ from: top.bestReplyUci.slice(0, 2), to: top.bestReplyUci.slice(2, 4), color: 'blue' }]
          : [];
      return {
        fen: top.fen,
        lastMove: top.lastMove,
        arrows: top.feedback?.arrows.length ? top.feedback.arrows : replyArrow,
        hintSquares: [],
        badge: null,
        score: top.score,
        interactive: true,
        allowedColor: 'both' as const,
      };
    }

    // Mode C: Show Moves (PV Walkthrough — ALSO interactive so dragging any opponent/player piece enters What-If!)
    if (showPvIndex !== null && currentPlyData) {
      const c = new Chess(currentPlyData.fenBefore);
      const pv = currentPlyData.pvUci.slice(0, 6);
      let lm: { from: string; to: string } | null = null;
      for (let i = 0; i <= showPvIndex && i < pv.length; i++) {
        const u = pv[i];
        try {
          const m = c.move({
            from: u.slice(0, 2),
            to: u.slice(2, 4),
            promotion: u[4] as PieceSymbol | undefined,
          });
          if (m) lm = { from: m.from, to: m.to };
        } catch {
          break;
        }
      }
      const nextUci = pv[showPvIndex + 1];
      const arrows: BoardArrow[] = nextUci
        ? [{ from: nextUci.slice(0, 2), to: nextUci.slice(2, 4), color: 'green' }]
        : [];
      return {
        fen: c.fen(),
        lastMove: lm,
        arrows,
        hintSquares: [],
        badge: null,
        score: currentPlyData.evalBefore,
        interactive: true,
        allowedColor: 'both' as const,
      };
    }

    // Mode D: Mainline Review Playback (supports dragging any piece to enter What-If immediately!)
    if (currentPlyData) {
      return {
        fen: currentPlyData.fenAfter,
        lastMove: { from: currentPlyData.uci.slice(0, 2), to: currentPlyData.uci.slice(2, 4) },
        arrows: currentPlyData.coach.arrows,
        hintSquares: [],
        badge: { square: currentPlyData.uci.slice(2, 4), classification: currentPlyData.classification },
        score: currentPlyData.evalAfter,
        interactive: true,
        allowedColor: 'both' as const,
      };
    }

    return {
      fen: startFen,
      lastMove: null,
      arrows: [],
      hintSquares: [],
      badge: null,
      score: { type: 'cp' as const, value: 20 },
      interactive: Boolean(review),
      allowedColor: 'both' as const,
    };
  }, [retryMode, review, whatIfState, showPvIndex, currentPlyData]);

  // Handle board move: either Retry Mistakes verification OR What-If live exploration
  const handleBoardMove = async (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (!review) return false;

    // 1. Retry Mistakes mode
    if (retryMode) {
      const plyIdx = retryMode.mistakeIndices[retryMode.cursor];
      const item = review.plies[plyIdx];
      if (!item) return false;
      const uci = `${from}${to}${promotion ?? ''}`;
      if (uci === item.bestMoveUci) {
        playChessSound('correct', settings.soundEnabled);
        setRetryMode({
          ...retryMode,
          status: 'correct',
          solved: retryMode.solved + 1,
          message: `Tepat sekali! ${item.bestMoveSan ?? uci} adalah langkah terbaik Coach di posisi ini.`,
        });
        return true;
      }

      // Check with Stockfish if user found an alternative almost-as-good move (<= 5% win loss)
      const c = new Chess(item.fenBefore);
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      const evalAfter = await stockfishService.analyzePosition(c.fen(), { depth: 10, movetimeMs: 140 });
      const { winLoss } = classifyMove({
        color: item.color,
        evalBefore: item.evalBefore,
        evalAfter: evalAfter.topScore,
        isBook: false,
        isEngineBest: false,
      });

      if (winLoss <= 5) {
        playChessSound('correct', settings.soundEnabled);
        setRetryMode({
          ...retryMode,
          status: 'correct',
          solved: retryMode.solved + 1,
          message: `Mantap! ${m.san} jauh lebih kuat dibanding ${item.san} dan menjaga posisimu tetap solid.`,
        });
      } else {
        playChessSound('wrong', settings.soundEnabled);
        setRetryMode({
          ...retryMode,
          status: 'wrong',
          message: `${m.san} masih kurang optimal (evaluasi turun). Coba lagi atau tekan Hint!`,
        });
      }
      return true;
    }

    // 2. What-If Free Exploration (off mainline — never mutates saved review, supports moving BOTH sides!)
    const baseTop = whatIfState ? whatIfState.history[whatIfState.history.length - 1] : null;
    const baseFen = baseTop ? baseTop.fen : displayView.fen;
    const baseScore = baseTop ? baseTop.score : displayView.score;
    const c = new Chess(baseFen);
    let moved;
    try {
      moved = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!moved) return false;

    const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    playChessSound(c.inCheck() ? 'check' : moved.captured ? 'capture' : 'move', settings.soundEnabled);

    const anchorPly = whatIfState ? whatIfState.anchorPly : activePly;
    const label = whatIfState
      ? whatIfState.label
      : showPvIndex !== null
        ? 'Menguji Variasi Best Move'
        : 'Eksplorasi "Bagaimana Jika?"';
    const fenAfter = c.fen();

    const prevHistory = whatIfState
      ? whatIfState.history
      : [
          {
            fen: baseFen,
            lastMove: displayView.lastMove,
            score: baseScore,
            feedback: currentPlyData?.coach ?? null,
          },
        ];

    const newStep = {
      fen: fenAfter,
      san: moved.san,
      lastMove: { from: moved.from, to: moved.to },
      score: baseScore,
      feedback: null as CoachFeedback | null,
    };

    whatIfAbortRef.current?.abort();
    const ctrl = new AbortController();
    whatIfAbortRef.current = ctrl;

    setShowPvIndex(null);
    setWhatIfState({
      anchorPly,
      label,
      history: [...prevHistory, newStep],
      thinking: true,
    });

    try {
      const [beforeRes, afterRes] = await Promise.all([
        stockfishService.analyzePosition(baseFen, { depth: 10, movetimeMs: 140, signal: ctrl.signal }),
        stockfishService.analyzePosition(fenAfter, { depth: 11, movetimeMs: 170, signal: ctrl.signal }),
      ]);
      if (ctrl.signal.aborted) return true;

      const { classification } = classifyMove({
        color: moved.color,
        evalBefore: beforeRes.topScore,
        evalAfter: afterRes.topScore,
        isBook: false,
        isEngineBest: beforeRes.bestMove === uci,
      });

      const fb = explainMove({
        ply: anchorPly + prevHistory.length,
        fenBefore: baseFen,
        fenAfter,
        playedUci: uci,
        playedSan: moved.san,
        color: moved.color,
        classification,
        evalBefore: beforeRes.topScore,
        evalAfter: afterRes.topScore,
        bestMoveUci: beforeRes.bestMove,
        pvUci: beforeRes.lines[0]?.uciMoves,
      });

      setWhatIfState((prev) => {
        if (!prev) return null;
        const lastIdx = prev.history.length - 1;
        if (prev.history[lastIdx]?.fen !== fenAfter) return prev;
        const updated = [...prev.history];
        updated[lastIdx] = {
          ...updated[lastIdx],
          score: afterRes.topScore,
          feedback: fb,
          bestReplyUci: afterRes.bestMove,
        };
        return { ...prev, history: updated, thinking: false };
      });
    } catch {
      // Aborted by newer navigation
    }
    return true;
  };

  /** Launches What-If right after playing Stockfish's Best Move so the user can move opponent pieces to test why it works. */
  const startTestBestMove = async () => {
    if (!currentPlyData?.bestMoveUci) return;
    whatIfAbortRef.current?.abort();
    const ctrl = new AbortController();
    whatIfAbortRef.current = ctrl;
    setShowPvIndex(null);

    const bestUci = currentPlyData.bestMoveUci;
    const c = new Chess(currentPlyData.fenBefore);
    const m = c.move({
      from: bestUci.slice(0, 2),
      to: bestUci.slice(2, 4),
      promotion: bestUci[4] as PieceSymbol | undefined,
    });
    if (!m) return;

    playChessSound(c.inCheck() ? 'check' : m.captured ? 'capture' : 'move', settings.soundEnabled);
    const fenAfterBest = c.fen();
    const oppTurnLabel = c.turn() === 'w' ? 'Putih' : 'Hitam';

    setWhatIfState({
      anchorPly: activePly,
      label: `Menguji Best Move (${m.san})`,
      history: [
        {
          fen: currentPlyData.fenBefore,
          lastMove: null,
          score: currentPlyData.evalBefore,
          feedback: currentPlyData.coach,
        },
        {
          fen: fenAfterBest,
          san: m.san,
          lastMove: { from: m.from, to: m.to },
          score: currentPlyData.evalBefore,
          feedback: {
            headline: `Best Move ${m.san} Dijalankan — Sekarang Gerakkan ${oppTurnLabel}!`,
            explanation: `Sekarang giliran ${oppTurnLabel}. Coba geser bidak ${oppTurnLabel} bebas di papan (atau tekan "Mainkan Balasan Terbaik") untuk melihat langsung kenapa ${m.san} sangat kuat dan sulit dibalas!`,
            arrows: [{ from: m.from, to: m.to, color: 'green' }],
            motifTags: ['Uji Best Move', 'Gerakkan Lawan'],
            classification: 'best',
          },
        },
      ],
      thinking: true,
    });

    try {
      const afterRes = await stockfishService.analyzePosition(fenAfterBest, {
        depth: 11,
        movetimeMs: 180,
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return;
      setWhatIfState((prev) => {
        if (!prev) return null;
        const lastIdx = prev.history.length - 1;
        if (prev.history[lastIdx]?.fen !== fenAfterBest) return prev;
        const updated = [...prev.history];
        updated[lastIdx] = {
          ...updated[lastIdx],
          score: afterRes.topScore,
          bestReplyUci: afterRes.bestMove,
        };
        return { ...prev, history: updated, thinking: false };
      });
    } catch {
      // ignore
    }
  };

  /** Launches What-If right after the played move and immediately plays the opponent's best punishing reply (or lets user move opponent). */
  const playEngineReplyInWhatIf = async () => {
    const baseTop = whatIfState ? whatIfState.history[whatIfState.history.length - 1] : null;
    const targetFen = baseTop ? baseTop.fen : displayView.fen;
    const temp = new Chess(targetFen);
    if (temp.isGameOver()) return;

    let moveUci = baseTop?.bestReplyUci;
    if (!moveUci) {
      whatIfAbortRef.current?.abort();
      const ctrl = new AbortController();
      whatIfAbortRef.current = ctrl;
      if (whatIfState) setWhatIfState((p) => (p ? { ...p, thinking: true } : null));
      try {
        const res = await stockfishService.analyzePosition(targetFen, {
          depth: 11,
          movetimeMs: 180,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;
        moveUci = res.bestMove;
      } catch {
        return;
      }
    }
    if (!moveUci || moveUci.length < 4) return;
    await handleBoardMove(
      moveUci.slice(0, 2),
      moveUci.slice(2, 4),
      moveUci[4] as 'q' | 'r' | 'b' | 'n' | undefined,
    );
  };

  const undoWhatIfStep = () => {
    if (!whatIfState) return;
    whatIfAbortRef.current?.abort();
    if (whatIfState.history.length <= 2) {
      setWhatIfState(null);
      return;
    }
    setWhatIfState({
      ...whatIfState,
      history: whatIfState.history.slice(0, -1),
      thinking: false,
    });
  };

  const startRetryMistakes = () => {
    if (!review || !selectedGame) return;
    const mistakeIndices = review.plies
      .map((p, idx) => ({ p, idx }))
      .filter(
        ({ p }) =>
          p.color === selectedGame.userColor &&
          (p.classification === 'blunder' || p.classification === 'mistake' || p.classification === 'miss'),
      )
      .map(({ idx }) => idx);

    if (mistakeIndices.length === 0) return;
    exitSubModes();
    setRetryMode({
      mistakeIndices,
      cursor: 0,
      solved: 0,
      status: 'asking',
      hintShown: false,
      message: `Di partai aslinya kamu memainkan ${review.plies[mistakeIndices[0]].san}. Temukan langkah yang lebih baik!`,
    });
  };

  const jumpNextKeyMoment = () => {
    if (!review) return;
    exitSubModes();
    const isKey = (c: MoveClassification) =>
      c === 'blunder' || c === 'mistake' || c === 'miss' || c === 'brilliant' || c === 'great';
    const next = review.plies.find((p) => p.ply > activePly && isKey(p.classification));
    const fallback = review.plies.find((p) => isKey(p.classification));
    if (next) setActivePly(next.ply);
    else if (fallback) setActivePly(fallback.ply);
  };

  // List View when no game is selected
  if (!selectedGame) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-4 pb-20 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#f0ece4]">Game Review & Coach</h1>
            <p className="mt-1 text-sm text-[#a6a29a]">
              Pilih partai lawan Bot yang sudah kamu mainkan untuk dibedah penuh dengan Stockfish 19, Show Moves, What-If, dan Retry Mistakes.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const demo = createDemoBotGame();
              await onSaveDemoGame(demo);
              setSelectedId(demo.id);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-[#81b64c]/40 bg-[#81b64c]/15 px-4 py-2.5 text-xs font-bold text-[#a6d973] transition hover:bg-[#81b64c]/25"
          >
            <Sparkles className="h-4 w-4" />
            Coba Partai Contoh (Demo Review)
          </button>
        </div>

        <PersonalInsightsCard games={games} onAction={onNavigate} />

        {games.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#262421] p-10 text-center">
            <SearchCheck className="mx-auto h-10 w-10 text-[#81b64c]" />
            <h2 className="mt-3 text-lg font-bold text-[#f0ece4]">Belum Ada Riwayat Partai</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#a6a29a]">
              Mainkan partai di menu <strong>Main vs Bot</strong>, atau klik tombol <strong>Coba Partai Contoh</strong> di atas untuk langsung mencoba fitur Game Review & Coach.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {games.map((g) => (
              <div
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#262421] p-4 transition hover:border-white/20"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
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
                    <span className="font-bold text-[#f0ece4]">
                      vs {g.botName} ({g.botElo})
                    </span>
                    <span className="rounded bg-[#34312d] px-2 py-0.5 text-[10px] text-[#c7c2b8]">
                      {g.userColor === 'w' ? 'Putih' : 'Hitam'} • {g.mode === 'coach' ? 'Coach' : 'Challenge'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#9c978d]">
                    {new Date(g.createdAt).toLocaleString('id-ID')} • {g.movesSan.length} ply • {g.termination}
                    {g.review && (
                      <span className="ml-2 font-semibold text-[#95c95e]">
                        Akurasi: {g.userColor === 'w' ? g.review.whiteAccuracy : g.review.blackAccuracy}%
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                  >
                    <SearchCheck className="h-3.5 w-3.5" />
                    {g.review ? 'Buka Review' : 'Analisis Sekarang'}
                  </button>
                  <button
                    type="button"
                    title="Hapus partai"
                    onClick={() => void onDeleteGame(g.id)}
                    className="rounded-lg p-2 text-[#8b867d] hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const userMistakeCount =
    review?.plies.filter(
      (p) =>
        p.color === selectedGame.userColor &&
        (p.classification === 'blunder' || p.classification === 'mistake' || p.classification === 'miss'),
    ).length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 pb-20 md:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              exitSubModes();
              setRetryMode(null);
              setSelectedId(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#262421] px-3 py-1.5 text-xs font-semibold text-[#d6d1c7] ring-1 ring-white/10 hover:bg-[#312e2b]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Riwayat
          </button>
          <div>
            <h1 className="text-base font-extrabold text-[#f0ece4] md:text-lg">
              Game Review — Kamu vs {selectedGame.botName} ({selectedGame.botElo})
            </h1>
            <div className="text-xs text-[#a6a29a]">
              {selectedGame.termination} • {selectedGame.movesSan.length} ply
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="inline-flex items-center gap-1 rounded-lg bg-[#262421] px-3 py-1.5 text-xs font-semibold text-[#d6d1c7] ring-1 ring-white/10 hover:bg-[#312e2b]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Putar
          </button>
          {review && !analyzing && (
            <button
              type="button"
              onClick={() => void runAnalysis(selectedGame)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#262421] px-3 py-1.5 text-xs font-semibold text-[#c7c2b8] ring-1 ring-white/10 hover:bg-[#312e2b]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Analisis Ulang
            </button>
          )}
        </div>
      </div>

      {/* Analysis Progress Banner */}
      {analyzing && progress && (
        <div className="rounded-xl border border-[#81b64c]/40 bg-[#262421] p-4">
          <div className="flex items-center justify-between text-xs font-bold text-[#f0ece4]">
            <span>
              {progress.phase === 'refining'
                ? 'Memverifikasi titik kritis (Selective MultiPV)...'
                : 'Stockfish 19 sedang membedah seluruh partai...'}
            </span>
            <span className="text-[#95c95e]">
              {progress.current}/{progress.total}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#161512]">
            <div
              style={{
                width: `${Math.min(100, (progress.current / Math.max(1, progress.total)) * 100)}%`,
              }}
              className="h-full rounded-full bg-[#81b64c] transition-all duration-200"
            />
          </div>
        </div>
      )}

      {/* Main 2-column Review Workspace */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,550px)_1fr]">
        {/* Left: Eval Bar + Board + Mode Banner + Playback Controls */}
        <div className="space-y-3">
          {/* Active Sub-mode Banner */}
          {(whatIfState || showPvIndex !== null || retryMode) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-bold text-amber-200">
                  {retryMode
                    ? `Mode Coba Ulang Kesalahan (${retryMode.cursor + 1}/${retryMode.mistakeIndices.length})`
                    : whatIfState
                      ? `${whatIfState.label} (${whatIfState.history
                          .slice(1)
                          .map((h) => h.san)
                          .filter(Boolean)
                          .join(' → ')})`
                      : `Lihat Garis Terbaik (Show Moves): langkah ${(showPvIndex ?? 0) + 1}/${Math.min(6, currentPlyData?.pvUci.length ?? 0)}`}
                </div>
                {(whatIfState || showPvIndex !== null) && (
                  <div className="text-[11px] text-amber-100/80">
                    Giliran{' '}
                    <strong>
                      {displayView.fen.split(' ')[1] === 'w' ? 'Putih' : 'Hitam'}
                      {displayView.fen.split(' ')[1] !== selectedGame.userColor ? ' (Bidak Lawan)' : ' (Bidak Kamu)'}
                    </strong>{' '}
                    — kamu bebas menggerakkan bidak di papan untuk uji variasi!
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {whatIfState && (
                  <button
                    type="button"
                    onClick={undoWhatIfStep}
                    className="inline-flex items-center gap-1 rounded-md bg-[#262421] px-2.5 py-1 text-[11px] font-bold text-[#f0ece4] ring-1 ring-white/15 hover:bg-[#34312d]"
                  >
                    <ChevronLeft className="h-3 w-3" />
                    Undo 1 Langkah
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    exitSubModes();
                    setRetryMode(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[#161512] px-2.5 py-1 text-[11px] font-bold text-[#f0ece4] hover:bg-black"
                >
                  <Undo2 className="h-3 w-3" />
                  Kembali ke Partai
                </button>
              </div>
            </div>
          )}

          <div className="flex items-stretch gap-2">
            <div className="hidden sm:flex">
              <EvalBar score={displayView.score} orientation={orientation} />
            </div>
            <div className="flex-1">
              <ChessBoard
                fen={displayView.fen}
                orientation={orientation}
                theme={settings.boardTheme}
                interactive={displayView.interactive}
                allowedColor={displayView.allowedColor}
                lastMove={displayView.lastMove}
                arrows={displayView.arrows}
                badge={displayView.badge}
                hintSquares={displayView.hintSquares}
                showCoordinates={settings.showCoordinates}
                onMove={handleBoardMove}
              />
            </div>
          </div>

          <div className="sm:hidden">
            <EvalBar score={displayView.score} orientation={orientation} horizontal />
          </div>

          {/* Playback Controls */}
          {review && !retryMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#262421] p-2.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    exitSubModes();
                    setActivePly(0);
                  }}
                  className="rounded-lg bg-[#312e2b] p-2 text-[#f0ece4] hover:bg-[#3e3b37]"
                  title="Awal partai"
                >
                  <ChevronFirst className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exitSubModes();
                    setActivePly((p) => Math.max(0, p - 1));
                  }}
                  className="rounded-lg bg-[#312e2b] p-2 text-[#f0ece4] hover:bg-[#3e3b37]"
                  title="Langkah sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exitSubModes();
                    setActivePly((p) => Math.min(review.plies.length, p + 1));
                  }}
                  className="rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                >
                  Berikutnya
                  <ChevronRight className="ml-1 inline h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exitSubModes();
                    setActivePly(review.plies.length);
                  }}
                  className="rounded-lg bg-[#312e2b] p-2 text-[#f0ece4] hover:bg-[#3e3b37]"
                  title="Akhir partai"
                >
                  <ChevronLast className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={jumpNextKeyMoment}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#34312d] px-3 py-2 text-xs font-bold text-amber-300 hover:bg-[#413d38]"
                >
                  <Target className="h-3.5 w-3.5" />
                  Key Moment
                </button>
                {userMistakeCount > 0 && (
                  <button
                    type="button"
                    onClick={startRetryMistakes}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-3 py-2 text-xs font-bold text-red-300 ring-1 ring-red-500/40 hover:bg-red-500/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Coba Ulang ({userMistakeCount})
                  </button>
                )}
              </div>
            </div>
          )}

          {review && !whatIfState && !retryMode && (
            <p className="text-center text-[11px] text-[#a6a29a]">
              Giliran saat ini:{' '}
              <strong className="text-[#f0ece4]">
                {displayView.fen.split(' ')[1] === 'w' ? 'Putih' : 'Hitam'}
                {displayView.fen.split(' ')[1] !== selectedGame.userColor ? ' (Bidak Lawan)' : ' (Bidak Kamu)'}
              </strong>{' '}
              — klik atau geser bidaknya langsung di papan untuk menguji skenario <strong>What-If</strong>!
            </p>
          )}
        </div>

        {/* Right Column: Coach Panel + Accuracy Summary + Eval Chart + Move List */}
        <div className="flex flex-col gap-4">
          {/* Retry Mistakes Interactive Panel */}
          {retryMode && review ? (
            <div className="rounded-xl border border-amber-400/40 bg-[#262421] p-5 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Latihan Coba Ulang Kesalahan ({retryMode.cursor + 1}/{retryMode.mistakeIndices.length})
              </div>
              <p className="text-sm leading-relaxed text-[#f0ece4]">{retryMode.message}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {retryMode.status !== 'correct' && (
                  <button
                    type="button"
                    onClick={() => setRetryMode({ ...retryMode, hintShown: true })}
                    className="rounded-lg bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                  >
                    Tampilkan Hint
                  </button>
                )}
                {retryMode.status === 'correct' && retryMode.cursor + 1 < retryMode.mistakeIndices.length && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextCur = retryMode.cursor + 1;
                      const nextPly = review.plies[retryMode.mistakeIndices[nextCur]];
                      setRetryMode({
                        ...retryMode,
                        cursor: nextCur,
                        status: 'asking',
                        hintShown: false,
                        message: `Di partai aslinya kamu memainkan ${nextPly.san}. Temukan langkah yang lebih baik!`,
                      });
                    }}
                    className="rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                  >
                    Kesalahan Berikutnya →
                  </button>
                )}
                {retryMode.status === 'correct' && retryMode.cursor + 1 >= retryMode.mistakeIndices.length && (
                  <button
                    type="button"
                    onClick={() => setRetryMode(null)}
                    className="rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512]"
                  >
                    Selesai! ({retryMode.solved}/{retryMode.mistakeIndices.length} Tuntas)
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Coach Panel with Show Moves / What-If / Opponent Testing actions */
            <CoachPanel
              feedback={
                whatIfState
                  ? whatIfState.history[whatIfState.history.length - 1]?.feedback ?? null
                  : currentPlyData
                    ? currentPlyData.coach
                    : review
                      ? {
                          headline: `Ringkasan Partai • Estimasi Performa ${review.estimatedElo}`,
                          explanation: `Akurasi Putih ${review.whiteAccuracy}% dan Hitam ${review.blackAccuracy}%. Gunakan tombol Berikutnya atau klik Grafik Evaluasi untuk membedah ide setiap langkah.`,
                          arrows: [],
                          motifTags: ['Game Review'],
                        }
                      : null
              }
              thinking={Boolean(whatIfState?.thinking)}
              subtitle={
                whatIfState
                  ? whatIfState.label
                  : showPvIndex !== null
                    ? 'Show Moves (Bisa geser bidak lawan!)'
                    : currentPlyData
                      ? `Langkah ${Math.ceil(currentPlyData.ply / 2)}${currentPlyData.color === 'w' ? '.' : '...'} ${currentPlyData.san}`
                      : 'Ringkasan'
              }
            >
              {whatIfState ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={whatIfState.thinking}
                    onClick={() => void playEngineReplyInWhatIf()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-3 py-1.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e] disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Mainkan Balasan Terbaik ({displayView.fen.split(' ')[1] === 'w' ? 'Putih' : 'Hitam'})
                  </button>
                  <button
                    type="button"
                    onClick={undoWhatIfStep}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#34312d] px-3 py-1.5 text-xs font-bold text-[#f0ece4] hover:bg-[#413d38]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Undo 1 Langkah
                  </button>
                  <button
                    type="button"
                    onClick={exitSubModes}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-[#a6a29a] hover:bg-white/5"
                  >
                    Kembali ke Partai
                  </button>
                </div>
              ) : (
                currentPlyData &&
                currentPlyData.pvUci.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {showPvIndex === null ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void startTestBestMove()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-3 py-1.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            Uji Best Move ({currentPlyData.bestMoveSan ?? currentPlyData.bestMoveUci})
                          </button>
                          <button
                            type="button"
                            onClick={() => void playEngineReplyInWhatIf()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-bold text-red-300 ring-1 ring-red-500/40 hover:bg-red-500/30"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Lihat Balasan Lawan
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowPvIndex(0)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3 py-1.5 text-xs font-bold text-[#d6d1c7] hover:bg-[#413d38]"
                          >
                            <Compass className="h-3.5 w-3.5 text-[#95c95e]" />
                            Show Moves (PV)
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={showPvIndex <= 0}
                            onClick={() => setShowPvIndex((i) => Math.max(0, (i ?? 0) - 1))}
                            className="rounded-lg bg-[#34312d] px-2.5 py-1.5 text-xs font-bold text-[#f0ece4] disabled:opacity-40"
                          >
                            ← Mundur PV
                          </button>
                          <button
                            type="button"
                            disabled={showPvIndex + 1 >= Math.min(6, currentPlyData.pvUci.length)}
                            onClick={() =>
                              setShowPvIndex((i) =>
                                Math.min(Math.min(6, currentPlyData.pvUci.length) - 1, (i ?? 0) + 1),
                              )
                            }
                            className="rounded-lg bg-[#81b64c] px-3 py-1.5 text-xs font-extrabold text-[#161512] disabled:opacity-40"
                          >
                            Lanjut PV →
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowPvIndex(null)}
                            className="rounded-lg px-2.5 py-1.5 text-xs text-[#a6a29a] hover:bg-white/5"
                          >
                            Tutup PV
                          </button>
                        </>
                      )}
                    </div>
                    <div className="text-[11px] text-[#9c978d]">
                      Langkah terbaik: <strong className="text-[#f0ece4]">{currentPlyData.bestMoveSan ?? currentPlyData.bestMoveUci}</strong> • Kamu bisa langsung menggerakkan bidak lawan di papan kapan saja.
                    </div>
                  </div>
                )
              )}
            </CoachPanel>
          )}

          {review && !retryMode && (
            <AiCoachBox
              context={
                whatIfState
                  ? {
                      fen: displayView.fen,
                      fenBefore:
                        whatIfState.history.length >= 2
                          ? whatIfState.history[whatIfState.history.length - 2].fen
                          : displayView.fen,
                      playedSan: whatIfState.history[whatIfState.history.length - 1]?.san,
                      evalAfter: displayView.score,
                      bestMoveUci: whatIfState.history[whatIfState.history.length - 1]?.bestReplyUci,
                      deterministicFeedback:
                        whatIfState.history[whatIfState.history.length - 1]?.feedback ?? null,
                    }
                  : currentPlyData
                    ? {
                        fen: currentPlyData.fenAfter,
                        fenBefore: currentPlyData.fenBefore,
                        playedSan: currentPlyData.san,
                        classification: currentPlyData.classification,
                        evalBefore: currentPlyData.evalBefore,
                        evalAfter: currentPlyData.evalAfter,
                        bestMoveUci: currentPlyData.bestMoveUci,
                        bestMoveSan: currentPlyData.bestMoveSan,
                        pvUci: currentPlyData.pvUci,
                        deterministicFeedback: currentPlyData.coach,
                      }
                    : null
              }
              onOpenSettings={onOpenSettings}
            />
          )}

          {/* Accuracy & Classification Breakdown */}
          {review && (
            <div className="rounded-xl border border-white/10 bg-[#262421] p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[#1c1a17] p-2.5">
                  <div className="text-[11px] text-[#a6a29a]">Akurasi Putih</div>
                  <div className="text-xl font-black text-[#f0ece4]">{review.whiteAccuracy}%</div>
                </div>
                <div className="rounded-lg bg-[#1c1a17] p-2.5">
                  <div className="text-[11px] text-[#a6a29a]">Akurasi Hitam</div>
                  <div className="text-xl font-black text-[#f0ece4]">{review.blackAccuracy}%</div>
                </div>
                <div className="rounded-lg bg-[#1c1a17] p-2.5">
                  <div className="text-[11px] text-[#a6a29a]">Estimasi ELO</div>
                  <div className="text-xl font-black text-[#95c95e]">{review.estimatedElo}</div>
                </div>
              </div>

              <EvalChart
                plies={review.plies}
                activePly={activePly}
                onSelectPly={(ply) => {
                  exitSubModes();
                  setRetryMode(null);
                  setActivePly(ply);
                }}
              />

              {/* Compact Classification Counts */}
              <div className="grid grid-cols-4 gap-1.5">
                {SUMMARY_CATS.map((cat) => {
                  const meta = CLASSIFICATION_META[cat];
                  const userCount = review.counts[selectedGame.userColor][cat];
                  return (
                    <div
                      key={cat}
                      className="rounded-lg bg-[#1c1a17] px-1.5 py-1.5 text-center ring-1 ring-white/5"
                      title={`${meta.label} milik kamu`}
                    >
                      <div style={{ color: meta.colorHex }} className="text-xs font-black">
                        {meta.symbol}
                      </div>
                      <div className="text-sm font-extrabold text-[#f0ece4]">{userCount}</div>
                      <div className="text-[10px] text-[#9b968c]">{meta.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clickable Annotated Move List */}
          {review && (
            <div className="rounded-xl border border-white/10 bg-[#262421] p-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
                Daftar Langkah Beranotasi
              </div>
              <div className="max-h-48 overflow-y-auto rounded-lg bg-[#1c1a17] p-1.5 text-xs">
                <div className="grid grid-cols-2 gap-1">
                  {review.plies.map((p) => {
                    const meta = CLASSIFICATION_META[p.classification];
                    const selected = activePly === p.ply && !whatIfState && showPvIndex === null;
                    return (
                      <button
                        key={p.ply}
                        type="button"
                        onClick={() => {
                          exitSubModes();
                          setRetryMode(null);
                          setActivePly(p.ply);
                        }}
                        className={`flex items-center justify-between rounded px-2 py-1 text-left font-mono transition ${
                          selected
                            ? 'bg-[#81b64c]/25 text-[#f0ece4] ring-1 ring-[#81b64c]'
                            : 'text-[#d6d1c7] hover:bg-white/5'
                        }`}
                      >
                        <span>
                          <span className="mr-1.5 text-[#7c7870]">
                            {Math.ceil(p.ply / 2)}
                            {p.color === 'w' ? '.' : '...'}
                          </span>
                          <span className="font-semibold">{p.san}</span>
                        </span>
                        <span
                          style={{ color: meta.colorHex }}
                          className="text-[11px] font-black"
                          title={meta.label}
                        >
                          {meta.symbol}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
