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
  Sparkles,
  Target,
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
import { GameHistoryList } from '../components/GameHistoryList';
import { RetryMistakesPanel, type RetryModeState } from '../components/RetryMistakesPanel';
import { explainMove } from '../engine/coachEngine';
import { reviewSavedGame, type ReviewProgress } from '../engine/gameReviewer';
import { parsePgnToSavedGame } from '../engine/pgnImport';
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
  // 1) "Show Moves" (PV walkthrough) + live Stockfish Eval Bar per PV step
  const [showPvIndex, setShowPvIndex] = useState<number | null>(null);
  const [pvEvalScore, setPvEvalScore] = useState<EngineScore | null>(null);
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
  const [retryMode, setRetryMode] = useState<RetryModeState | null>(null);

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

  // Keyboard navigation (Left / Right) when not in Retry Mistakes or typing in an input
  useEffect(() => {
    if (!review || retryMode) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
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
    setPvEvalScore(null);
    setWhatIfState(null);
  };

  // Compute live Stockfish eval whenever stepping through Show Moves (PV) so the Eval Bar updates on every step
  const showPvFen = useMemo(() => {
    if (showPvIndex === null || !currentPlyData) return null;
    const c = new Chess(currentPlyData.fenBefore);
    const pv = currentPlyData.pvUci.slice(0, 6);
    for (let i = 0; i <= showPvIndex && i < pv.length; i++) {
      const u = pv[i];
      try {
        if (!c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as PieceSymbol | undefined })) {
          break;
        }
      } catch {
        break;
      }
    }
    return c.fen();
  }, [showPvIndex, currentPlyData]);

  useEffect(() => {
    if (!showPvFen) {
      setPvEvalScore(null);
      return;
    }
    const board = new Chess(showPvFen);
    if (board.isCheckmate()) {
      setPvEvalScore({ type: 'mate', value: board.turn() === 'w' ? -1 : 1, delivered: true });
      return;
    }
    if (board.isDraw()) {
      setPvEvalScore({ type: 'cp', value: 0 });
      return;
    }
    whatIfAbortRef.current?.abort();
    const ctrl = new AbortController();
    whatIfAbortRef.current = ctrl;
    void stockfishService
      .analyzePosition(showPvFen, {
        depth: 12,
        movetimeMs: 220,
        signal: ctrl.signal,
        onUpdate: (partial) => {
          if (!ctrl.signal.aborted) setPvEvalScore(partial.topScore);
        },
      })
      .then((res) => {
        if (!ctrl.signal.aborted) setPvEvalScore(res.topScore);
      })
      .catch(() => {
        // Ignore abort
      });
    return () => ctrl.abort();
  }, [showPvFen]);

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
      const baseArrows = top.feedback?.arrows ?? [];
      const replyArrow: BoardArrow[] =
        top.bestReplyUci && top.bestReplyUci.length >= 4
          ? [{ from: top.bestReplyUci.slice(0, 2), to: top.bestReplyUci.slice(2, 4), color: 'blue' }]
          : [];
      const hasReplyAlready = replyArrow.length > 0 && baseArrows.some((a) => a.from === replyArrow[0].from && a.to === replyArrow[0].to);
      return {
        fen: top.fen,
        lastMove: top.lastMove,
        arrows: hasReplyAlready ? baseArrows : [...baseArrows, ...replyArrow],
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
        score: pvEvalScore ?? currentPlyData.evalBefore,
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
  }, [retryMode, review, whatIfState, showPvIndex, pvEvalScore, currentPlyData]);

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
      whatIfAbortRef.current?.abort();
      const ctrl = new AbortController();
      whatIfAbortRef.current = ctrl;
      try {
        const evalAfter = await stockfishService.analyzePosition(c.fen(), {
          depth: 10,
          movetimeMs: 140,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return true;
        const { winLoss } = classifyMove({
          color: item.color,
          evalBefore: item.evalBefore,
          evalAfter: evalAfter.topScore,
          isBook: false,
          isEngineBest: false,
        });

        if (winLoss <= 5) {
          playChessSound('correct', settings.soundEnabled);
          setRetryMode((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'correct',
                  solved: prev.solved + 1,
                  message: `Mantap! ${m.san} jauh lebih kuat dibanding ${item.san} dan menjaga posisimu tetap solid.`,
                }
              : null,
          );
        } else {
          playChessSound('wrong', settings.soundEnabled);
          setRetryMode((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'wrong',
                  message: `${m.san} masih kurang optimal (evaluasi turun). Coba lagi atau tekan Hint!`,
                }
              : null,
          );
        }
      } catch {
        // Ignore aborted or failed retry evaluation cleanly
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
        stockfishService.analyzePosition(baseFen, { depth: 11, movetimeMs: 160, signal: ctrl.signal }),
        stockfishService.analyzePosition(fenAfter, {
          depth: 13,
          movetimeMs: 280,
          signal: ctrl.signal,
          onUpdate: (partial) => {
            if (ctrl.signal.aborted) return;
            setWhatIfState((prev) => {
              if (!prev) return null;
              const lastIdx = prev.history.length - 1;
              if (prev.history[lastIdx]?.fen !== fenAfter) return prev;
              const updated = [...prev.history];
              updated[lastIdx] = { ...updated[lastIdx], score: partial.topScore };
              return { ...prev, history: updated };
            });
          },
        }),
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
        refutationPvUci: afterRes.lines[0]?.uciMoves,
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
        if (ctrl.signal.aborted) {
          setWhatIfState((p) => (p ? { ...p, thinking: false } : null));
          return;
        }
        moveUci = res.bestMove;
      } catch {
        setWhatIfState((p) => (p ? { ...p, thinking: false } : null));
        return;
      }
    }
    if (!moveUci || moveUci.length < 4) {
      setWhatIfState((p) => (p ? { ...p, thinking: false } : null));
      return;
    }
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
      <GameHistoryList
        games={games}
        onCreateDemo={async () => {
          const demo = createDemoBotGame();
          await onSaveDemoGame(demo);
          setSelectedId(demo.id);
        }}
        onImportPgn={async (pgn, color) => {
          const imported = parsePgnToSavedGame(pgn, color);
          await onSaveDemoGame(imported);
          setSelectedId(imported.id);
        }}
        onSelectGame={setSelectedId}
        onDeleteGame={onDeleteGame}
        onNavigate={onNavigate}
      />
    );
  }

  const userMistakeCount =
    review?.plies.filter(
      (p) =>
        p.color === selectedGame.userColor &&
        (p.classification === 'blunder' || p.classification === 'mistake' || p.classification === 'miss'),
    ).length ?? 0;

  return (
    <div className="mx-auto max-w-[1220px] space-y-5 p-4 pb-24 md:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              exitSubModes();
              setRetryMode(null);
              setSelectedId(null);
            }}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Riwayat
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-white md:text-xl">
              Game Review — Kamu vs {selectedGame.botName}{' '}
              <span className="font-mono-num text-sm text-[#c4c0b9]">({selectedGame.botElo})</span>
            </h1>
            <div className="font-mono-num text-xs text-[#b5b1a9]">
              {selectedGame.termination} • {selectedGame.movesSan.length} ply
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Putar
          </button>
          {review && !analyzing && (
            <button
              type="button"
              onClick={() => void runAnalysis(selectedGame)}
              className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Analisis Ulang
            </button>
          )}
        </div>
      </div>

      {/* Analysis Progress Banner */}
      {analyzing && progress && (
        <div className="arena-panel rounded-2xl border-[#81b64c]/50 p-4">
          <div className="flex items-center justify-between text-xs font-extrabold text-white">
            <span>
              {progress.phase === 'refining'
                ? 'Memverifikasi titik kritis (Selective MultiPV)...'
                : 'Stockfish 19 sedang membedah seluruh partai...'}
            </span>
            <span className="font-mono-num text-[#95c95e]">
              {progress.current}/{progress.total}
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#1f1e1b]">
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
                allowArrows={settings.allowArrows}
                onMove={handleBoardMove}
              />
            </div>
          </div>

          <div className="sm:hidden">
            <EvalBar score={displayView.score} orientation={orientation} horizontal />
          </div>

          {/* Playback Controls */}
          {review && !retryMode && (
            <div className="arena-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    exitSubModes();
                    setActivePly(0);
                  }}
                  className="btn-arena-secondary rounded-lg p-2"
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
                  className="btn-arena-secondary rounded-lg p-2"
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
                  className="btn-arena-primary rounded-xl px-4 py-2 text-xs font-extrabold"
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
                  className="btn-arena-secondary rounded-lg p-2"
                  title="Akhir partai"
                >
                  <ChevronLast className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={jumpNextKeyMoment}
                  className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold text-amber-300"
                >
                  <Target className="h-3.5 w-3.5" />
                  Key Moment
                </button>
                {userMistakeCount > 0 && (
                  <button
                    type="button"
                    onClick={startRetryMistakes}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/20 px-3 py-2 text-xs font-extrabold text-rose-300 transition hover:bg-rose-500/30"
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
            <RetryMistakesPanel
              retryMode={retryMode}
              review={review}
              onShowHint={() => setRetryMode({ ...retryMode, hintShown: true })}
              onNextMistake={() => {
                whatIfAbortRef.current?.abort();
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
              onFinish={() => {
                whatIfAbortRef.current?.abort();
                setRetryMode(null);
              }}
            />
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
            <div className="arena-panel space-y-3.5 rounded-2xl p-4">
              <div className="grid grid-cols-3 divide-x divide-[#3a3733] rounded-xl bg-[#1f1e1b] py-3 text-center">
                <div className="px-2">
                  <div className="text-[11px] font-semibold text-[#c4c0b9]">Akurasi Putih</div>
                  <div className="font-mono-num text-xl font-extrabold text-white">
                    {review.whiteAccuracy}%
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-[11px] font-semibold text-[#c4c0b9]">Akurasi Hitam</div>
                  <div className="font-mono-num text-xl font-extrabold text-white">
                    {review.blackAccuracy}%
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-[11px] font-semibold text-[#c4c0b9]">Estimasi ELO</div>
                  <div className="font-mono-num text-xl font-extrabold text-[#95c95e]">
                    {review.estimatedElo}
                  </div>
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
                      className="rounded-xl bg-[#302e2b] px-1.5 py-2 text-center"
                      title={`${meta.label} milik kamu`}
                    >
                      <div style={{ color: meta.colorHex }} className="text-xs font-black">
                        {meta.symbol}
                      </div>
                      <div className="font-mono-num text-sm font-extrabold text-white">
                        {userCount}
                      </div>
                      <div className="text-[10px] font-semibold text-[#b5b1a9]">{meta.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clickable Annotated Move List */}
          {review && (
            <div className="arena-panel rounded-2xl p-4">
              <div className="mb-2 text-xs font-extrabold text-[#d2cec7]">
                Daftar Langkah Beranotasi
              </div>
              <div className="max-h-48 overflow-y-auto rounded-xl bg-[#1f1e1b] p-2 text-xs">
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
                        className={`font-mono-num flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                          selected
                            ? 'bg-[#2a3521] text-white ring-1 ring-[#81b64c]'
                            : 'text-[#d2cec7] hover:bg-[#302e2b] hover:text-white'
                        }`}
                      >
                        <span>
                          <span className="mr-1.5 text-[#9e9a92]">
                            {Math.ceil(p.ply / 2)}
                            {p.color === 'w' ? '.' : '...'}
                          </span>
                          <span className="font-bold">{p.san}</span>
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
