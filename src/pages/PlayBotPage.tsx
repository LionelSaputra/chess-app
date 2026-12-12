import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  Clock,
  Flag,
  Lightbulb,
  RotateCcw,
  SearchCheck,
  Shield,
  Undo2,
} from 'lucide-react';
import type {
  BoardArrow,
  BotProfile,
  CoachFeedback,
  EngineScore,
  GameResult,
  OpeningBotSetup,
  PieceColor,
  PlayMode,
  SavedGame,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { BOT_PROFILES } from '../data/bots';
import { matchOpeningBook } from '../data/ecoBook';
import { BotLobby, TIME_PRESETS, type TimePreset } from '../components/BotLobby';
import { ChessBoard } from '../components/ChessBoard';
import { EvalBar } from '../components/EvalBar';
import { CoachPanel } from '../components/CoachPanel';
import { AiCoachBox } from '../components/AiCoachBox';
import { explainMove, isTacticalSacrifice, uciToSan } from '../engine/coachEngine';
import { classifyMove } from '../engine/moveClassifier';
import { stockfishService } from '../engine/stockfishWorker';
import { formatClockSeconds } from '../storage/repository';
import { playChessSound } from '../utils/sound';

interface PlayBotPageProps {
  settings: UserSettings;
  progress: UserProgress;
  onGameSaved: (game: SavedGame, challengeDelta?: number) => void;
  onOpenReview: (gameId: string) => void;
  onOpenSettings: () => void;
  initialOpening?: OpeningBotSetup | null;
  onClearInitialOpening?: () => void;
}

export function PlayBotPage({
  settings,
  progress,
  onGameSaved,
  onOpenReview,
  onOpenSettings,
  initialOpening,
  onClearInitialOpening,
}: PlayBotPageProps) {
  const [selectedBot, setSelectedBot] = useState<BotProfile>(BOT_PROFILES[1]);
  const [mode, setMode] = useState<PlayMode>('coach');
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const [timePreset, setTimePreset] = useState<TimePreset>('none');

  // Active game state
  const [gameActive, setGameActive] = useState(false);
  const [userColor, setUserColor] = useState<PieceColor>('w');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [fen, setFen] = useState(() => new Chess().fen());
  const [movesUci, setMovesUci] = useState<string[]>([]);
  const [movesSan, setMovesSan] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [botThinking, setBotThinking] = useState(false);
  const [coachThinking, setCoachThinking] = useState(false);
  const [liveScore, setLiveScore] = useState<EngineScore>({ type: 'cp', value: 20 });
  const [coachFeedback, setCoachFeedback] = useState<CoachFeedback | null>(null);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [hintSquares, setHintSquares] = useState<string[]>([]);
  const [canRetryBlunder, setCanRetryBlunder] = useState(false);
  const [whiteTime, setWhiteTime] = useState(0);
  const [blackTime, setBlackTime] = useState(0);
  const [finishedGame, setFinishedGame] = useState<SavedGame | null>(null);

  const chessRef = useRef<Chess>(new Chess());
  const abortRef = useRef<AbortController | null>(null);
  const gameEndedRef = useRef(false);
  const cachedBeforeRef = useRef<{
    fen: string;
    topScore: EngineScore;
    bestMove: string;
    pvUci: string[];
  } | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stockfishService.cancelAll();
    };
  }, []);

  // Live clock tick when time control is enabled
  useEffect(() => {
    if (!gameActive || finishedGame || timePreset === 'none') return;
    const timer = window.setInterval(() => {
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteTime((t) => Math.max(0, t - 1));
      } else {
        setBlackTime((t) => Math.max(0, t - 1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gameActive, finishedGame, timePreset]);

  // Finalize game safely outside state updaters when either clock reaches 0
  useEffect(() => {
    if (!gameActive || finishedGame || timePreset === 'none') return;
    if (whiteTime <= 0) {
      finalizeGame(userColor === 'w' ? 'loss' : 'win', 'Waktu habis');
    } else if (blackTime <= 0) {
      finalizeGame(userColor === 'b' ? 'loss' : 'win', 'Waktu habis');
    }
  }, [gameActive, finishedGame, timePreset, whiteTime, blackTime, userColor]);

  const finalizeGame = (result: GameResult, termination: string) => {
    if (gameEndedRef.current) return;
    gameEndedRef.current = true;
    abortRef.current?.abort();
    setBotThinking(false);
    setCoachThinking(false);
    playChessSound('end', settings.soundEnabled);

    const saved: SavedGame = {
      id: `game_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
      botId: selectedBot.id,
      botName: selectedBot.name,
      botElo: selectedBot.elo,
      userColor,
      mode,
      result,
      termination,
      movesUci: [...movesUciRef.current],
      movesSan: [...movesSanRef.current],
      finalFen: chessRef.current.fen(),
    };

    // Update challenge ELO delta only in challenge mode
    let delta = 0;
    if (mode === 'challenge' && saved.movesUci.length >= 6) {
      const expected = 1 / (1 + Math.pow(10, (selectedBot.elo - progress.challengeRating) / 400));
      const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
      delta = Math.round(32 * (actual - expected));
    }

    setFinishedGame(saved);
    onGameSaved(saved, delta);
  };

  // Refs to always read fresh move arrays inside async callbacks
  const movesUciRef = useRef<string[]>([]);
  const movesSanRef = useRef<string[]>([]);

  const checkGameEnd = (): boolean => {
    const c = chessRef.current;
    if (!c.isGameOver()) return false;
    if (c.isCheckmate()) {
      const winner: PieceColor = c.turn() === 'w' ? 'b' : 'w';
      setLiveScore({ type: 'mate', value: winner === 'w' ? 1 : -1, delivered: true });
      finalizeGame(winner === userColor ? 'win' : 'loss', 'Skakmat');
    } else if (c.isStalemate()) {
      setLiveScore({ type: 'cp', value: 0 });
      finalizeGame('draw', 'Pat (Stalemate)');
    } else if (c.isThreefoldRepetition()) {
      setLiveScore({ type: 'cp', value: 0 });
      finalizeGame('draw', 'Pengulangan 3 kali');
    } else if (c.isInsufficientMaterial()) {
      setLiveScore({ type: 'cp', value: 0 });
      finalizeGame('draw', 'Material tidak cukup');
    } else {
      setLiveScore({ type: 'cp', value: 0 });
      finalizeGame('draw', 'Seri (Aturan 50 langkah)');
    }
    return true;
  };

  const triggerBotTurn = async (
    bot: BotProfile,
    activeUserColor: PieceColor,
    activeMode: PlayMode = mode,
  ) => {
    const c = chessRef.current;
    if (c.isGameOver() || c.turn() === activeUserColor) return;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBotThinking(true);

    try {
      // Natural short thinking pause so moves feel organic
      await new Promise((r) => setTimeout(r, 240));
      if (ctrl.signal.aborted) return;

      const uci = await stockfishService.getBotMove(c.fen(), bot, ctrl.signal);
      if (ctrl.signal.aborted || !uci) return;

      const moved = c.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] as PieceSymbol | undefined,
      });
      if (!moved) return;

      movesUciRef.current = [...movesUciRef.current, uci];
      movesSanRef.current = [...movesSanRef.current, moved.san];
      setMovesUci(movesUciRef.current);
      setMovesSan(movesSanRef.current);
      setFen(c.fen());
      setLastMove({ from: moved.from, to: moved.to });
      setArrows([]);
      setHintSquares([]);

      if (timePreset !== 'none') {
        const inc = TIME_PRESETS[timePreset].inc;
        if (moved.color === 'w') setWhiteTime((t) => t + inc);
        else setBlackTime((t) => t + inc);
      }

      playChessSound(
        c.inCheck() ? 'check' : moved.captured ? 'capture' : moved.flags.includes('k') || moved.flags.includes('q') ? 'castle' : 'move',
        settings.soundEnabled,
      );

      setBotThinking(false);
      if (checkGameEnd()) return;

      // Cache full baseline eval for Live Coach after bot moves so handleUserMove skips redundant fenBefore search
      if (activeMode === 'coach') {
        const postBotFen = c.fen();
        const evalRes = await stockfishService.analyzePosition(postBotFen, {
          depth: 15,
          movetimeMs: 700,
          signal: ctrl.signal,
          onUpdate: (partial) => {
            if (!ctrl.signal.aborted) {
              setLiveScore(partial.topScore);
            }
          },
        });
        if (!ctrl.signal.aborted) {
          cachedBeforeRef.current = {
            fen: postBotFen,
            topScore: evalRes.topScore,
            bestMove: evalRes.bestMove,
            pvUci: evalRes.lines[0]?.uciMoves ?? [],
          };
          setLiveScore(evalRes.topScore);
        }
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setBotThinking(false);
      }
    }
  };

  const startNewGame = () => {
    abortRef.current?.abort();
    stockfishService.cancelAll();
    const fresh = new Chess();
    chessRef.current = fresh;
    movesUciRef.current = [];
    movesSanRef.current = [];

    const resolvedColor: PieceColor =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    setUserColor(resolvedColor);
    setOrientation(resolvedColor);
    setFen(fresh.fen());
    setMovesUci([]);
    setMovesSan([]);
    setLastMove(null);
    setArrows([]);
    setHintSquares([]);
    setCanRetryBlunder(false);
    setFinishedGame(null);
    gameEndedRef.current = false;
    setLiveScore({ type: 'cp', value: 20 });
    cachedBeforeRef.current = null;

    const preset = TIME_PRESETS[timePreset];
    setWhiteTime(preset.seconds);
    setBlackTime(preset.seconds);

    setCoachFeedback(
      mode === 'coach'
        ? {
            headline: `Mode Coach Aktif vs ${selectedBot.name} (${selectedBot.elo})`,
            explanation:
              resolvedColor === 'w'
                ? 'Kamu bermain sebagai Putih! Mulai dengan menguasai pusat (seperti e4 atau d4) dan kembangkan Kuda serta Gajah.'
                : 'Kamu bermain sebagai Hitam! Tunggu langkah pembukaan bot lalu balas dengan menguasai pusat dan menjaga keamanan Raja.',
            arrows: [],
            motifTags: ['Opening', 'Live Coach'],
          }
        : null,
    );
    setGameActive(true);

    if (resolvedColor === 'b') {
      void triggerBotTurn(selectedBot, 'b');
    }
  };

  // Launch directly into Live Coach practice from an Opening handoff
  useEffect(() => {
    if (!initialOpening) return;
    abortRef.current?.abort();
    stockfishService.cancelAll();

    const fresh = new Chess();
    const uciList: string[] = [];
    const sanList: string[] = [];
    let lm: { from: string; to: string } | null = null;
    for (const u of initialOpening.movesUci) {
      if (u.length < 4) break;
      try {
        const m = fresh.move({
          from: u.slice(0, 2),
          to: u.slice(2, 4),
          promotion: u[4] as PieceSymbol | undefined,
        });
        if (!m) break;
        uciList.push(u);
        sanList.push(m.san);
        lm = { from: m.from, to: m.to };
      } catch {
        break;
      }
    }

    chessRef.current = fresh;
    movesUciRef.current = uciList;
    movesSanRef.current = sanList;

    setMode('coach');
    setUserColor(initialOpening.side);
    setOrientation(initialOpening.side);
    setFen(fresh.fen());
    setMovesUci(uciList);
    setMovesSan(sanList);
    setLastMove(lm);
    setArrows([]);
    setHintSquares([]);
    setCanRetryBlunder(false);
    setFinishedGame(null);
    gameEndedRef.current = false;
    cachedBeforeRef.current = null;

    const preset = TIME_PRESETS[timePreset];
    setWhiteTime(preset.seconds);
    setBlackTime(preset.seconds);

    setCoachFeedback({
      headline: `Latihan ${initialOpening.name} (${initialOpening.eco}) vs ${selectedBot.name}`,
      explanation: `Posisi pembukaan sudah disiapkan (${sanList.length} langkah). Rencana middlegame: ${initialOpening.middlegamePlan}`,
      arrows: [],
      motifTags: [initialOpening.eco, 'Opening Practice', 'Live Coach'],
    });
    setGameActive(true);
    onClearInitialOpening?.();

    if (fresh.turn() !== initialOpening.side) {
      void triggerBotTurn(selectedBot, initialOpening.side, 'coach');
    } else {
      const startFen = fresh.fen();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      void stockfishService
        .analyzePosition(startFen, {
          depth: 12,
          movetimeMs: 220,
          signal: ctrl.signal,
          onUpdate: (partial) => {
            if (!ctrl.signal.aborted) setLiveScore(partial.topScore);
          },
        })
        .then((evalRes) => {
          if (ctrl.signal.aborted) return;
          cachedBeforeRef.current = {
            fen: startFen,
            topScore: evalRes.topScore,
            bestMove: evalRes.bestMove,
            pvUci: evalRes.lines[0]?.uciMoves ?? [],
          };
          setLiveScore(evalRes.topScore);
        })
        .catch(() => {
          // Ignore abort
        });
    }
  }, [initialOpening, onClearInitialOpening]);

  const handleUserMove = async (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (!gameActive || finishedGame || botThinking) return false;
    const c = chessRef.current;
    if (c.turn() !== userColor) return false;

    const fenBefore = c.fen();

    let moved;
    try {
      moved = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!moved) return false;

    const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    movesUciRef.current = [...movesUciRef.current, uci];
    movesSanRef.current = [...movesSanRef.current, moved.san];
    setMovesUci(movesUciRef.current);
    setMovesSan(movesSanRef.current);
    setFen(c.fen());
    setLastMove({ from: moved.from, to: moved.to });
    setHintSquares([]);
    setArrows([]);
    setCanRetryBlunder(false);

    if (timePreset !== 'none') {
      const inc = TIME_PRESETS[timePreset].inc;
      if (moved.color === 'w') setWhiteTime((t) => t + inc);
      else setBlackTime((t) => t + inc);
    }

    playChessSound(
      c.inCheck()
        ? 'check'
        : moved.promotion
          ? 'promote'
          : moved.captured
            ? 'capture'
            : moved.flags.includes('k') || moved.flags.includes('q')
              ? 'castle'
              : 'move',
      settings.soundEnabled,
    );

    if (checkGameEnd()) return true;

    // Live Coach real-time move evaluation & idea explanation
    if (mode === 'coach') {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setCoachThinking(true);

      try {
        const cached =
          cachedBeforeRef.current?.fen === fenBefore ? cachedBeforeRef.current : null;
        cachedBeforeRef.current = null;

        let beforeScore: EngineScore;
        let beforeBestMove: string;
        let beforePv: string[] | undefined;
        let afterEval;

        if (cached) {
          beforeScore = cached.topScore;
          beforeBestMove = cached.bestMove;
          beforePv = cached.pvUci;
          afterEval = await stockfishService.analyzePosition(c.fen(), {
            depth: 12,
            movetimeMs: 220,
            signal: ctrl.signal,
            onUpdate: (partial) => {
              if (!ctrl.signal.aborted) setLiveScore(partial.topScore);
            },
          });
        } else {
          const [beforeBest, afterRes] = await Promise.all([
            stockfishService.analyzePosition(fenBefore, {
              depth: 11,
              movetimeMs: 160,
              signal: ctrl.signal,
            }),
            stockfishService.analyzePosition(c.fen(), {
              depth: 12,
              movetimeMs: 220,
              signal: ctrl.signal,
              onUpdate: (partial) => {
                if (!ctrl.signal.aborted) setLiveScore(partial.topScore);
              },
            }),
          ]);
          beforeScore = beforeBest.topScore;
          beforeBestMove = beforeBest.bestMove;
          beforePv = beforeBest.lines[0]?.uciMoves;
          afterEval = afterRes;
        }

        if (ctrl.signal.aborted) {
          setCoachThinking(false);
          return true;
        }

        const openingHit = movesUciRef.current.length <= 10 ? matchOpeningBook(movesUciRef.current) : null;
        const { classification } = classifyMove({
          color: userColor,
          evalBefore: beforeScore,
          evalAfter: afterEval.topScore,
          isBook: Boolean(openingHit),
          isEngineBest: beforeBestMove === uci,
          isSacrifice: !openingHit && isTacticalSacrifice(fenBefore, uci),
        });

        const feedback = explainMove({
          ply: movesUciRef.current.length,
          fenBefore,
          fenAfter: c.fen(),
          playedUci: uci,
          playedSan: moved.san,
          color: userColor,
          classification,
          evalBefore: beforeScore,
          evalAfter: afterEval.topScore,
          bestMoveUci: beforeBestMove,
          pvUci: beforePv,
          refutationPvUci: afterEval.lines[0]?.uciMoves,
          openingName: openingHit?.name,
        });

        setLiveScore(afterEval.topScore);
        setCoachFeedback(feedback);
        setArrows(feedback.arrows);
        setCoachThinking(false);

        const isSevereMistake = classification === 'blunder' || classification === 'mistake' || classification === 'miss';
        if (isSevereMistake) {
          setCanRetryBlunder(true);
          playChessSound('wrong', settings.soundEnabled);
          return true;
        }
      } catch (e) {
        setCoachThinking(false);
        if ((e as Error).name === 'AbortError') return true;
      }
    }

    void triggerBotTurn(selectedBot, userColor);
    return true;
  };

  const handleRetryLastMove = () => {
    if (!canRetryBlunder && (mode !== 'coach' || movesUciRef.current.length === 0)) return;
    abortRef.current?.abort();
    setCoachThinking(false);
    cachedBeforeRef.current = null;
    const c = chessRef.current;

    // Undo back to user's turn
    if (c.turn() !== userColor) {
      c.undo();
      movesUciRef.current = movesUciRef.current.slice(0, -1);
      movesSanRef.current = movesSanRef.current.slice(0, -1);
    } else if (movesUciRef.current.length >= 2) {
      c.undo();
      c.undo();
      movesUciRef.current = movesUciRef.current.slice(0, -2);
      movesSanRef.current = movesSanRef.current.slice(0, -2);
    }

    setMovesUci([...movesUciRef.current]);
    setMovesSan([...movesSanRef.current]);
    setFen(c.fen());
    const prevUci = movesUciRef.current[movesUciRef.current.length - 1];
    setLastMove(prevUci ? { from: prevUci.slice(0, 2), to: prevUci.slice(2, 4) } : null);
    setCanRetryBlunder(false);
    setArrows([]);
    setCoachFeedback({
      headline: 'Bagus! Coba Cari Langkah Lebih Kuat',
      explanation: 'Langkah sebelumnya dibatalkan. Perhatikan ancaman lawan atau tekan tombol Hint jika butuh petunjuk ide.',
      arrows: [],
      motifTags: ['Retry'],
    });
    const undoFen = c.fen();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    void stockfishService
      .analyzePosition(undoFen, { depth: 10, movetimeMs: 140, signal: ctrl.signal })
      .then((evalRes) => {
        if (ctrl.signal.aborted) return;
        cachedBeforeRef.current = {
          fen: undoFen,
          topScore: evalRes.topScore,
          bestMove: evalRes.bestMove,
          pvUci: evalRes.lines[0]?.uciMoves ?? [],
        };
        setLiveScore(evalRes.topScore);
      })
      .catch(() => {
        // Ignore abort
      });
  };

  const handleRequestHint = async () => {
    if (!gameActive || finishedGame || mode !== 'coach' || botThinking || chessRef.current.turn() !== userColor) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCoachThinking(true);
    try {
      const currentFen = chessRef.current.fen();
      const res = await stockfishService.analyzePosition(currentFen, {
        depth: 12,
        movetimeMs: 220,
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted || !res.bestMove) {
        setCoachThinking(false);
        return;
      }

      const bestSan = uciToSan(currentFen, res.bestMove) ?? res.bestMove;
      const fromSq = res.bestMove.slice(0, 2);
      const toSq = res.bestMove.slice(2, 4);
      const temp = new Chess(currentFen);
      temp.move({ from: fromSq, to: toSq, promotion: res.bestMove[4] as PieceSymbol | undefined });

      const fb = explainMove({
        ply: movesUciRef.current.length + 1,
        fenBefore: currentFen,
        fenAfter: temp.fen(),
        playedUci: res.bestMove,
        playedSan: bestSan,
        color: userColor,
        classification: 'best',
        evalBefore: res.topScore,
        evalAfter: res.topScore,
        bestMoveUci: res.bestMove,
        pvUci: res.lines[0]?.uciMoves,
      });

      setLiveScore(res.topScore);
      setHintSquares([fromSq]);
      setArrows([{ from: fromSq, to: toSq, color: 'green' }, ...fb.arrows.filter((a) => a.color !== 'green')]);
      setCoachFeedback({
        ...fb,
        headline: `Petunjuk Coach: Pertimbangkan ${bestSan}`,
      });
      setCoachThinking(false);
    } catch {
      setCoachThinking(false);
    }
  };

  const movePairs = useMemo(() => {
    const pairs: { num: number; white?: string; black?: string }[] = [];
    for (let i = 0; i < movesSan.length; i += 2) {
      pairs.push({ num: i / 2 + 1, white: movesSan[i], black: movesSan[i + 1] });
    }
    return pairs;
  }, [movesSan]);

  if (!gameActive) {
    return (
      <BotLobby
        selectedBot={selectedBot}
        mode={mode}
        colorChoice={colorChoice}
        timePreset={timePreset}
        progress={progress}
        onSelectBot={setSelectedBot}
        onSelectMode={setMode}
        onSelectColor={setColorChoice}
        onSelectTimePreset={setTimePreset}
        onStartGame={startNewGame}
      />
    );
  }

  return (
    <div className="mx-auto max-w-[1220px] p-4 pb-24 md:p-7">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
        {/* Left: Board + Eval Bar + Player Bars */}
        <div className="space-y-2.5">
          {/* Top Player (Bot or User if flipped) */}
          <div className="flex items-center justify-between rounded-xl border border-[#3f3c37] bg-[#262522] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black text-white shadow ${
                  orientation === userColor ? selectedBot.accentClass : 'from-[#81b64c] to-[#4e7a28]'
                }`}
              >
                {orientation === userColor ? selectedBot.avatarText : 'KM'}
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">
                  {orientation === userColor ? (
                    <>
                      {selectedBot.name}{' '}
                      <span className="font-mono-num text-xs font-semibold text-[#c4c0b9]">
                        ({selectedBot.elo})
                      </span>
                    </>
                  ) : (
                    'Kamu'
                  )}
                </div>
                {botThinking && orientation === userColor && (
                  <div className="text-xs font-semibold text-[#95c95e]">Sedang berpikir...</div>
                )}
              </div>
            </div>
            {timePreset !== 'none' && (
              <div className="font-mono-num flex items-center gap-1.5 rounded-lg bg-[#1f1e1b] px-3 py-1.5 text-sm font-extrabold text-white ring-1 ring-[#3f3c37]">
                <Clock className="h-3.5 w-3.5 text-[#c4c0b9]" />
                {formatClockSeconds(orientation === 'w' ? blackTime : whiteTime)}
              </div>
            )}
          </div>

          {/* Eval bar + Board */}
          <div className="flex items-stretch gap-2">
            {mode === 'coach' && settings.showEvalBarInCoach && (
              <div className="hidden sm:flex">
                <EvalBar score={liveScore} orientation={orientation} />
              </div>
            )}
            <div className="flex-1">
              <ChessBoard
                fen={fen}
                orientation={orientation}
                theme={settings.boardTheme}
                interactive={!finishedGame && !botThinking && !canRetryBlunder}
                allowedColor={userColor}
                lastMove={lastMove}
                arrows={arrows}
                hintSquares={hintSquares}
                showCoordinates={settings.showCoordinates}
                allowArrows={settings.allowArrows}
                premoveEnabled={
                  settings.allowPremove && gameActive && !finishedGame && !canRetryBlunder
                }
                onMove={handleUserMove}
              />
            </div>
          </div>

          {mode === 'coach' && settings.showEvalBarInCoach && (
            <div className="sm:hidden">
              <EvalBar score={liveScore} orientation={orientation} horizontal />
            </div>
          )}

          {/* Bottom Player */}
          <div className="flex items-center justify-between rounded-xl border border-[#3f3c37] bg-[#262522] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black text-white shadow ${
                  orientation === userColor ? 'from-[#81b64c] to-[#4e7a28]' : selectedBot.accentClass
                }`}
              >
                {orientation === userColor ? 'KM' : selectedBot.avatarText}
              </div>
              <div className="text-sm font-extrabold text-white">
                {orientation === userColor
                  ? `Kamu (${mode === 'coach' ? 'Mode Coach' : 'Challenge'})`
                  : `${selectedBot.name} (${selectedBot.elo})`}
              </div>
            </div>
            {timePreset !== 'none' && (
              <div className="font-mono-num flex items-center gap-1.5 rounded-lg bg-[#1f1e1b] px-3 py-1.5 text-sm font-extrabold text-white ring-1 ring-[#3f3c37]">
                <Clock className="h-3.5 w-3.5 text-[#c4c0b9]" />
                {formatClockSeconds(orientation === 'w' ? whiteTime : blackTime)}
              </div>
            )}
          </div>
        </div>

        {/* Right: Coach Panel + Game Over CTA + Move List + Controls */}
        <div className="flex flex-col gap-4">
          {/* Finished Game Banner */}
          {finishedGame && (
            <div className="arena-panel rounded-2xl border-[#81b64c]/60 p-5">
              <h2 className="text-xl font-extrabold text-white">
                {finishedGame.result === 'win'
                  ? `Kamu Menang vs ${finishedGame.botName}!`
                  : finishedGame.result === 'loss'
                    ? `${finishedGame.botName} Menang Kali Ini`
                    : `Partai Berakhir Seri`}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#d2cec7]">
                {finishedGame.termination} • Partai otomatis tersimpan di riwayat lokal. Bedah akurasi, Blunder, dan ide terbaik setiap langkah di Game Review!
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenReview(finishedGame.id)}
                  className="btn-arena-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
                >
                  <SearchCheck className="h-4 w-4" />
                  Mulai Game Review
                </button>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="btn-arena-secondary rounded-xl px-4 py-2.5 text-sm font-bold"
                >
                  Main Ulang
                </button>
                <button
                  type="button"
                  onClick={() => setGameActive(false)}
                  className="rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#c4c0b9] hover:bg-[#383531] hover:text-white"
                >
                  Ganti Bot
                </button>
              </div>
            </div>
          )}

          {/* Live Coach Panel */}
          {mode === 'coach' ? (
            <CoachPanel feedback={coachFeedback} thinking={coachThinking} subtitle="Live Coach">
              {canRetryBlunder && !finishedGame ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetryLastMove}
                    className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Coba Lagi (Undo)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCanRetryBlunder(false);
                      void triggerBotTurn(selectedBot, userColor);
                    }}
                    className="btn-arena-secondary rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    Tetap Lanjutkan
                  </button>
                </div>
              ) : (
                !finishedGame && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={botThinking || chessRef.current.turn() !== userColor}
                      onClick={handleRequestHint}
                      className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-40"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      Minta Hint
                    </button>
                    <button
                      type="button"
                      disabled={botThinking || movesUci.length === 0}
                      onClick={handleRetryLastMove}
                      className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Undo Langkah
                    </button>
                  </div>
                )
              )}
            </CoachPanel>
          ) : (
            <div className="arena-panel rounded-2xl border-amber-500/40 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-400">
                <Shield className="h-4 w-4" />
                Mode Challenge Aktif
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#d2cec7]">
                Evaluasi, Hint, dan Undo dinonaktifkan selama pertandingan. Selesaikan partai untuk melihat analisis lengkap & akurasimu di Game Review!
              </p>
            </div>
          )}

          {mode === 'coach' && (
            <AiCoachBox
              context={{
                fen,
                playedSan: movesSan[movesSan.length - 1],
                evalAfter: liveScore,
                deterministicFeedback: coachFeedback,
              }}
              onOpenSettings={onOpenSettings}
            />
          )}

          {/* Move List */}
          <div className="arena-panel flex-1 rounded-2xl p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#d2cec7]">
                Notasi Langkah (<span className="font-mono-num">{movesSan.length}</span> ply)
              </span>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="btn-arena-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Putar Papan
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl bg-[#1f1e1b] p-2.5 text-xs">
              {movePairs.length === 0 ? (
                <div className="py-6 text-center text-[#aba79f]">Belum ada langkah dimainkan.</div>
              ) : (
                <div className="space-y-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="font-mono-num grid grid-cols-[34px_1fr_1fr] items-center rounded-md px-2 py-1 odd:bg-white/[0.03]"
                    >
                      <span className="text-[#9e9a92]">{pair.num}.</span>
                      <span className="font-bold text-white">{pair.white ?? ''}</span>
                      <span className="font-bold text-[#d2cec7]">{pair.black ?? ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!finishedGame && (
              <div className="mt-3.5 flex flex-wrap justify-between gap-2 border-t border-[#3a3733] pt-3">
                <button
                  type="button"
                  onClick={() => setGameActive(false)}
                  className="rounded-xl px-3 py-1.5 text-xs font-bold text-[#c4c0b9] hover:bg-[#383531] hover:text-white"
                >
                  Kembali ke Pilihan Bot
                </button>
                <div className="flex gap-2">
                  {movesUci.length >= 4 && (
                    <button
                      type="button"
                      onClick={() => finalizeGame('loss', 'Menyerah')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 text-xs font-extrabold text-rose-300 transition hover:bg-rose-500/25"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Menyerah & Review
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
