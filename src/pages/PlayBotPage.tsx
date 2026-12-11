import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  Clock,
  Flag,
  Lightbulb,
  RotateCcw,
  SearchCheck,
  Shield,
  Sparkles,
  Swords,
  Undo2,
} from 'lucide-react';
import type {
  BoardArrow,
  BotProfile,
  CoachFeedback,
  EngineScore,
  GameResult,
  PieceColor,
  PlayMode,
  SavedGame,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { BOT_PROFILES } from '../data/bots';
import { matchOpeningBook } from '../data/ecoBook';
import { ChessBoard } from '../components/ChessBoard';
import { EvalBar } from '../components/EvalBar';
import { CoachPanel } from '../components/CoachPanel';
import { AiCoachBox } from '../components/AiCoachBox';
import { explainMove, isTacticalSacrifice, uciToSan } from '../engine/coachEngine';
import { classifyMove } from '../engine/moveClassifier';
import { stockfishService } from '../engine/stockfishWorker';
import { playChessSound } from '../utils/sound';

interface PlayBotPageProps {
  settings: UserSettings;
  progress: UserProgress;
  onGameSaved: (game: SavedGame, challengeDelta?: number) => void;
  onOpenReview: (gameId: string) => void;
  onOpenSettings: () => void;
}

type TimePreset = 'none' | '10+0' | '15+10';

const TIME_PRESETS: Record<TimePreset, { label: string; seconds: number; inc: number }> = {
  none: { label: 'Tanpa Batas', seconds: 0, inc: 0 },
  '10+0': { label: '10 Menit', seconds: 600, inc: 0 },
  '15+10': { label: '15+10', seconds: 900, inc: 10 },
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function PlayBotPage({
  settings,
  progress,
  onGameSaved,
  onOpenReview,
  onOpenSettings,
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
  const prevEvalRef = useRef<EngineScore>({ type: 'cp', value: 20 });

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
        setWhiteTime((t) => {
          if (t <= 1) {
            finalizeGame(userColor === 'w' ? 'loss' : 'win', 'Waktu habis');
            return 0;
          }
          return t - 1;
        });
      } else {
        setBlackTime((t) => {
          if (t <= 1) {
            finalizeGame(userColor === 'b' ? 'loss' : 'win', 'Waktu habis');
            return 0;
          }
          return t - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gameActive, finishedGame, timePreset, userColor]);

  const finalizeGame = (result: GameResult, termination: string) => {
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
      finalizeGame(winner === userColor ? 'win' : 'loss', 'Skakmat');
    } else if (c.isStalemate()) {
      finalizeGame('draw', 'Pat (Stalemate)');
    } else if (c.isThreefoldRepetition()) {
      finalizeGame('draw', 'Pengulangan 3 kali');
    } else if (c.isInsufficientMaterial()) {
      finalizeGame('draw', 'Material tidak cukup');
    } else {
      finalizeGame('draw', 'Seri (Aturan 50 langkah)');
    }
    return true;
  };

  const triggerBotTurn = async (bot: BotProfile, activeUserColor: PieceColor) => {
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

      // Update baseline eval for Live Coach after bot moves
      if (mode === 'coach') {
        const evalRes = await stockfishService.analyzePosition(c.fen(), {
          depth: 10,
          movetimeMs: 140,
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted) {
          prevEvalRef.current = evalRes.topScore;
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
    setLiveScore({ type: 'cp', value: 20 });
    prevEvalRef.current = { type: 'cp', value: 20 };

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

  const handleUserMove = async (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (!gameActive || finishedGame || botThinking) return false;
    const c = chessRef.current;
    if (c.turn() !== userColor) return false;

    const fenBefore = c.fen();
    const evalBefore = prevEvalRef.current;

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
        const [beforeBest, afterEval] = await Promise.all([
          stockfishService.analyzePosition(fenBefore, { depth: 10, movetimeMs: 140, signal: ctrl.signal }),
          stockfishService.analyzePosition(c.fen(), { depth: 10, movetimeMs: 150, signal: ctrl.signal }),
        ]);

        if (ctrl.signal.aborted) return true;

        const openingHit = movesUciRef.current.length <= 10 ? matchOpeningBook(movesUciRef.current) : null;
        const { classification } = classifyMove({
          color: userColor,
          evalBefore: beforeBest.topScore ?? evalBefore,
          evalAfter: afterEval.topScore,
          isBook: Boolean(openingHit),
          isEngineBest: beforeBest.bestMove === uci,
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
          evalBefore: beforeBest.topScore,
          evalAfter: afterEval.topScore,
          bestMoveUci: beforeBest.bestMove,
          pvUci: beforeBest.lines[0]?.uciMoves,
          openingName: openingHit?.name,
        });

        setLiveScore(afterEval.topScore);
        prevEvalRef.current = afterEval.topScore;
        setCoachFeedback(feedback);
        setArrows(feedback.arrows);
        setCoachThinking(false);

        const isSevereMistake = classification === 'blunder' || classification === 'mistake' || classification === 'miss';
        if (isSevereMistake) {
          setCanRetryBlunder(true);
          playChessSound('wrong', settings.soundEnabled);
          // Give user a chance to click "Coba Lagi" before bot replies? No — let's pause bot reply when blunder/mistake OR allow takeback of 1 move!
          // Pausing bot briefly until user chooses "Coba Lagi" or "Lanjutkan" feels just like Chess.com Coach!
          return true;
        }
      } catch (e) {
        if ((e as Error).name === 'AbortError') return true;
        setCoachThinking(false);
      }
    }

    void triggerBotTurn(selectedBot, userColor);
    return true;
  };

  const handleRetryLastMove = () => {
    if (!canRetryBlunder && (mode !== 'coach' || movesUciRef.current.length === 0)) return;
    abortRef.current?.abort();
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
      if (ctrl.signal.aborted || !res.bestMove) return;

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
      <div className="mx-auto max-w-5xl space-y-6 p-4 pb-20 md:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#f0ece4]">Main vs Bot</h1>
          <p className="mt-1 text-sm text-[#a6a29a]">
            Pilih level Bot dari Pemula hingga Grandmaster, lalu tentukan apakah ingin dibimbing langsung oleh Coach atau bermain murni di Mode Challenge.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Bot Selector */}
          <div className="space-y-2.5 lg:col-span-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
              Pilih Karakter Bot (7 Level)
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {BOT_PROFILES.map((bot) => {
                const selected = selectedBot.id === bot.id;
                const rec = progress.botRecords[bot.id];
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => setSelectedBot(bot)}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-[#81b64c] bg-[#81b64c]/15 ring-1 ring-[#81b64c]'
                        : 'border-white/10 bg-[#262421] hover:border-white/25'
                    }`}
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-black text-white shadow ${bot.accentClass}`}
                    >
                      {bot.avatarText}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#f0ece4]">{bot.name}</span>
                        <span className="rounded bg-[#161512] px-2 py-0.5 text-xs font-extrabold text-[#95c95e]">
                          {bot.elo}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#c5c0b6]">{bot.title} • {bot.styleTag}</div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#9c978d]">{bot.bio}</p>
                      {rec && (
                        <div className="mt-1.5 text-[10px] font-semibold text-[#a6a29a]">
                          Rekor: <span className="text-[#95c95e]">{rec.wins}M</span> / {rec.draws}S / <span className="text-red-400">{rec.losses}K</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Match Configuration */}
          <div className="space-y-4 rounded-xl border border-white/10 bg-[#262421] p-5">
            <h2 className="text-sm font-bold text-[#f0ece4]">Pengaturan Partai</h2>

            <div>
              <label className="text-xs font-semibold text-[#a6a29a]">Mode Bermain</label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('coach')}
                  className={`rounded-lg border p-2.5 text-left text-xs transition ${
                    mode === 'coach'
                      ? 'border-[#81b64c] bg-[#81b64c]/20 text-[#f0ece4]'
                      : 'border-white/10 bg-[#1d1b18] text-[#a6a29a]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-[#95c95e]" />
                    Mode Coach
                  </div>
                  <p className="mt-1 text-[10px] leading-snug opacity-80">
                    Komentar ide live, Hint, peringatan blunder & Coba Lagi.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('challenge')}
                  className={`rounded-lg border p-2.5 text-left text-xs transition ${
                    mode === 'challenge'
                      ? 'border-amber-400 bg-amber-500/20 text-[#f0ece4]'
                      : 'border-white/10 bg-[#1d1b18] text-[#a6a29a]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <Shield className="h-3.5 w-3.5 text-amber-400" />
                    Challenge
                  </div>
                  <p className="mt-1 text-[10px] leading-snug opacity-80">
                    Murni tanpa bantuan, hitung rating, review setelah selesai.
                  </p>
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#a6a29a]">Main Sebagai</label>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    ['w', 'Putih'],
                    ['random', 'Acak'],
                    ['b', 'Hitam'],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setColorChoice(val)}
                    className={`rounded-lg border py-2 text-xs font-bold transition ${
                      colorChoice === val
                        ? 'border-[#81b64c] bg-[#81b64c]/20 text-[#f0ece4]'
                        : 'border-white/10 bg-[#1d1b18] text-[#a6a29a]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#a6a29a]">Kontrol Waktu</label>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['none', '10+0', '15+10'] as TimePreset[]).map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setTimePreset(tp)}
                    className={`rounded-lg border py-2 text-xs font-bold transition ${
                      timePreset === tp
                        ? 'border-[#81b64c] bg-[#81b64c]/20 text-[#f0ece4]'
                        : 'border-white/10 bg-[#1d1b18] text-[#a6a29a]'
                    }`}
                  >
                    {TIME_PRESETS[tp].label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={startNewGame}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#81b64c] py-3 text-sm font-extrabold text-[#161512] shadow-lg transition hover:bg-[#95c95e]"
            >
              <Swords className="h-4 w-4" />
              Mulai Main vs {selectedBot.name}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-4 pb-20 md:p-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
        {/* Left: Board + Eval Bar + Player Bars */}
        <div className="space-y-2.5">
          {/* Top Player (Bot or User if flipped) */}
          <div className="flex items-center justify-between rounded-lg bg-[#262421] px-3.5 py-2 ring-1 ring-white/10">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-black text-white ${
                  orientation === userColor ? selectedBot.accentClass : 'from-[#81b64c] to-emerald-800'
                }`}
              >
                {orientation === userColor ? selectedBot.avatarText : 'KM'}
              </div>
              <div>
                <div className="text-sm font-bold text-[#f0ece4]">
                  {orientation === userColor ? `${selectedBot.name} (${selectedBot.elo})` : 'Kamu'}
                </div>
                {botThinking && orientation === userColor && (
                  <div className="text-[11px] text-[#95c95e]">Sedang berpikir...</div>
                )}
              </div>
            </div>
            {timePreset !== 'none' && (
              <div className="flex items-center gap-1 rounded bg-[#161512] px-2.5 py-1 font-mono text-sm font-bold text-[#f0ece4]">
                <Clock className="h-3.5 w-3.5 text-[#a6a29a]" />
                {formatClock(orientation === 'w' ? blackTime : whiteTime)}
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
          <div className="flex items-center justify-between rounded-lg bg-[#262421] px-3.5 py-2 ring-1 ring-white/10">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-black text-white ${
                  orientation === userColor ? 'from-[#81b64c] to-emerald-800' : selectedBot.accentClass
                }`}
              >
                {orientation === userColor ? 'KM' : selectedBot.avatarText}
              </div>
              <div className="text-sm font-bold text-[#f0ece4]">
                {orientation === userColor ? `Kamu (${mode === 'coach' ? 'Mode Coach' : 'Challenge'})` : `${selectedBot.name} (${selectedBot.elo})`}
              </div>
            </div>
            {timePreset !== 'none' && (
              <div className="flex items-center gap-1 rounded bg-[#161512] px-2.5 py-1 font-mono text-sm font-bold text-[#f0ece4]">
                <Clock className="h-3.5 w-3.5 text-[#a6a29a]" />
                {formatClock(orientation === 'w' ? whiteTime : blackTime)}
              </div>
            )}
          </div>
        </div>

        {/* Right: Coach Panel + Game Over CTA + Move List + Controls */}
        <div className="flex flex-col gap-4">
          {/* Finished Game Banner */}
          {finishedGame && (
            <div className="rounded-xl border border-[#81b64c]/50 bg-gradient-to-br from-[#283321] to-[#262421] p-5 shadow-xl">
              <div className="text-xs font-bold uppercase tracking-wider text-[#95c95e]">
                Partai Selesai • {finishedGame.termination}
              </div>
              <h2 className="mt-1 text-xl font-extrabold text-[#f0ece4]">
                {finishedGame.result === 'win'
                  ? `Kamu Menang vs ${finishedGame.botName}!`
                  : finishedGame.result === 'loss'
                    ? `${finishedGame.botName} Menang Kali Ini`
                    : `Partai Berakhir Seri`}
              </h2>
              <p className="mt-1 text-xs text-[#c7c2b8]">
                Partai otomatis tersimpan di riwayat lokal. Bedah akurasi, Blunder, dan ide terbaik setiap langkah di Game Review!
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenReview(finishedGame.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#81b64c] px-4 py-2.5 text-sm font-extrabold text-[#161512] transition hover:bg-[#95c95e]"
                >
                  <SearchCheck className="h-4 w-4" />
                  Mulai Game Review
                </button>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="rounded-lg border border-white/15 bg-[#312e2b] px-4 py-2.5 text-sm font-semibold text-[#f0ece4] hover:bg-[#3d3a36]"
                >
                  Main Ulang
                </button>
                <button
                  type="button"
                  onClick={() => setGameActive(false)}
                  className="rounded-lg px-3 py-2.5 text-xs font-semibold text-[#a6a29a] hover:bg-white/5"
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-3.5 py-2 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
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
                    className="rounded-lg border border-white/15 bg-[#312e2b] px-3 py-2 text-xs font-semibold text-[#d6d1c7] hover:bg-[#3d3a36]"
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40 transition hover:bg-amber-500/30 disabled:opacity-40"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      Minta Hint
                    </button>
                    <button
                      type="button"
                      disabled={botThinking || movesUci.length === 0}
                      onClick={handleRetryLastMove}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3 py-1.5 text-xs font-semibold text-[#d6d1c7] hover:bg-[#413d38] disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Undo Langkah
                    </button>
                  </div>
                )
              )}
            </CoachPanel>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-[#262421] p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase text-amber-400">
                <Shield className="h-4 w-4" />
                Mode Challenge Aktif
              </div>
              <p className="mt-1 text-xs text-[#b8b3a8]">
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
          <div className="flex-1 rounded-xl border border-white/10 bg-[#262421] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
                Notasi Langkah ({movesSan.length} ply)
              </span>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#c7c2b8] hover:bg-white/5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Putar Papan
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-lg bg-[#1c1a17] p-2 text-xs">
              {movePairs.length === 0 ? (
                <div className="py-6 text-center text-[#78746c]">Belum ada langkah dimainkan.</div>
              ) : (
                <div className="space-y-1">
                  {movePairs.map((pair) => (
                    <div key={pair.num} className="grid grid-cols-[32px_1fr_1fr] items-center rounded px-2 py-1 odd:bg-white/[0.02]">
                      <span className="font-mono text-[#7c7870]">{pair.num}.</span>
                      <span className="font-mono font-semibold text-[#f0ece4]">{pair.white ?? ''}</span>
                      <span className="font-mono font-semibold text-[#d6d1c7]">{pair.black ?? ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!finishedGame && (
              <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setGameActive(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#a6a29a] hover:bg-white/5"
                >
                  Kembali ke Pilihan Bot
                </button>
                <div className="flex gap-2">
                  {movesUci.length >= 4 && (
                    <button
                      type="button"
                      onClick={() => finalizeGame('loss', 'Menyerah')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-400 ring-1 ring-red-500/30 hover:bg-red-500/25"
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
