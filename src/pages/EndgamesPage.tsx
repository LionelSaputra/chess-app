import { useEffect, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Lightbulb,
  RotateCcw,
  Shield,
  Trophy,
  Undo2,
} from 'lucide-react';
import type {
  BoardArrow,
  CoachFeedback,
  EndgameItem,
  EngineScore,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { ENDGAMES } from '../data/endgames';
import { TIER_META } from '../data/lessons';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { EvalBar } from '../components/EvalBar';
import { explainMove, uciToSan } from '../engine/coachEngine';
import { classifyMove, scoreToWinPercentForColor } from '../engine/moveClassifier';
import { stockfishService } from '../engine/stockfishWorker';
import { playChessSound } from '../utils/sound';

interface EndgamesPageProps {
  progress: UserProgress;
  settings: UserSettings;
  onCompleteEndgame: (endgameId: string) => void;
}

interface CachedBeforeEval {
  fen: string;
  score: EngineScore;
  bestMove: string;
  pvUci: string[];
}

export function EndgamesPage({ progress, settings, onCompleteEndgame }: EndgamesPageProps) {
  const [selected, setSelected] = useState<EndgameItem | null>(null);
  const [fen, setFen] = useState('');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [hintSquares, setHintSquares] = useState<string[]>([]);
  const [userMovesCount, setUserMovesCount] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState<'playing' | 'success' | 'failed'>('playing');
  const [coachFeedback, setCoachFeedback] = useState<CoachFeedback | null>(null);
  const [liveScore, setLiveScore] = useState<EngineScore>({ type: 'cp', value: 0 });
  const [pendingBotReplyUci, setPendingBotReplyUci] = useState<string | null>(null);

  const chessRef = useRef<Chess>(new Chess());
  const abortRef = useRef<AbortController | null>(null);
  const beforeEvalRef = useRef<CachedBeforeEval | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stockfishService.cancelAll();
    };
  }, []);

  const warmEvalForTurn = async (targetFen: string, signal: AbortSignal) => {
    try {
      const res = await stockfishService.analyzePosition(targetFen, {
        depth: 18,
        movetimeMs: 700,
        skillLevel: 20,
        signal,
        onUpdate: (partial) => {
          if (!signal.aborted) setLiveScore(partial.topScore);
        },
      });
      if (signal.aborted) return;
      beforeEvalRef.current = {
        fen: targetFen,
        score: res.topScore,
        bestMove: res.bestMove,
        pvUci: res.lines[0]?.uciMoves ?? (res.bestMove ? [res.bestMove] : []),
      };
      setLiveScore(res.topScore);
    } catch {
      // Ignore abort
    }
  };

  const startEndgame = (eg: EndgameItem) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const c = new Chess(eg.fen);
    chessRef.current = c;
    beforeEvalRef.current = null;
    setSelected(eg);
    setFen(c.fen());
    setLastMove(null);
    setArrows([]);
    setHintSquares([]);
    setUserMovesCount(0);
    setThinking(false);
    setStatus('playing');
    setPendingBotReplyUci(null);
    setLiveScore({ type: 'cp', value: eg.objective === 'win' ? (eg.userColor === 'w' ? 350 : -350) : 0 });
    setCoachFeedback({
      headline:
        eg.objective === 'win'
          ? 'Target: Menangkan Posisi Ini!'
          : `Target: Pertahankan Seri (${eg.drawTargetMoves ?? 8} langkah)!`,
      explanation: eg.principle,
      arrows: [],
      motifTags: [TIER_META[eg.tier].label, eg.objective === 'win' ? 'Win' : 'Draw'],
    });
    void warmEvalForTurn(c.fen(), ctrl.signal);
  };

  if (!selected) {
    return (
      <div className="mx-auto max-w-[1160px] space-y-6 p-4 pb-24 md:p-7">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            Endgame Trainer
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
            Praktikkan {ENDGAMES.length} teknik endgame terpenting dari Pemula hingga Pro secara langsung melawan Stockfish — lengkap dengan Eval Bar dan koreksi Coach otomatis di setiap langkah!
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {ENDGAMES.map((eg) => {
            const done = progress.completedEndgameIds.includes(eg.id);
            return (
              <button
                key={eg.id}
                type="button"
                onClick={() => startEndgame(eg)}
                className="arena-tile group flex flex-col justify-between rounded-2xl p-5 text-left"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TIER_META[eg.tier].badgeClass}`}>
                        {TIER_META[eg.tier].label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#383531] px-2 py-0.5 text-[11px] font-bold text-[#e2dfd9]">
                        {eg.objective === 'win' ? (
                          <>
                            <Trophy className="h-3 w-3 text-amber-400" /> Menang
                          </>
                        ) : (
                          <>
                            <Shield className="h-3 w-3 text-[#38bdf8]" /> Seri
                          </>
                        )}
                      </span>
                    </div>
                    {done && <CheckCircle2 className="h-4 w-4 text-[#95c95e]" />}
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-white group-hover:text-[#a6d973]">
                    {eg.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#c4c0b9]">{eg.principle}</p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 border-t border-[#3a3733] pt-3 text-xs font-extrabold text-[#95c95e]">
                  <Crown className="h-3.5 w-3.5" />
                  Latih Langsung vs Stockfish →
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const playEngineReplyUci = (replyUci: string) => {
    const c = chessRef.current;
    setPendingBotReplyUci(null);
    const opp = c.move({
      from: replyUci.slice(0, 2),
      to: replyUci.slice(2, 4),
      promotion: replyUci[4] as PieceSymbol | undefined,
    });
    if (opp) {
      setFen(c.fen());
      setLastMove({ from: opp.from, to: opp.to });
      playChessSound(c.inCheck() ? 'check' : opp.captured ? 'capture' : 'move', settings.soundEnabled);
    }

    if (c.isCheckmate()) {
      const winnerSign = c.turn() === 'w' ? -1 : 1;
      setLiveScore({ type: 'mate', value: winnerSign, delivered: true });
      setStatus('failed');
      playChessSound('wrong', settings.soundEnabled);
      setCoachFeedback({
        headline: 'Stockfish Menemukan Skakmat — Coba Lagi!',
        explanation: 'Gunakan tombol Ulang Posisi untuk mencoba teknik endgame ini lagi.',
        arrows: [],
        motifTags: ['Retry'],
        classification: 'blunder',
      });
      return;
    }
    if (c.isDraw()) {
      setLiveScore({ type: 'cp', value: 0 });
      if (selected.objective === 'draw') {
        setStatus('success');
        playChessSound('correct', settings.soundEnabled);
        onCompleteEndgame(selected.id);
        setCoachFeedback({
          headline: 'Pertahanan Seri Berhasil! (+45 XP)',
          explanation: 'Kamu berhasil memaksa hasil seri melawan Stockfish!',
          arrows: [],
          motifTags: ['Draw Held'],
          classification: 'great',
        });
      } else {
        setStatus('failed');
        setCoachFeedback({
          headline: 'Posisi Berakhir Seri — Coba Lagi!',
          explanation: 'Target posisi ini adalah menang penuh. Tekan Undo atau Ulang Posisi.',
          arrows: [],
          motifTags: ['Draw'],
          classification: 'mistake',
        });
      }
      return;
    }

    // Pre-warm eval for the player's next turn
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    void warmEvalForTurn(c.fen(), ctrl.signal);
  };

  const handleEndgameMove = async (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (status !== 'playing' || thinking || pendingBotReplyUci) return false;
    const c = chessRef.current;
    if (c.turn() !== selected.userColor) return false;

    const fenBefore = c.fen();
    let moved;
    try {
      moved = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!moved) return false;

    const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    const fenAfter = c.fen();
    const nextCount = userMovesCount + 1;
    setUserMovesCount(nextCount);
    setFen(fenAfter);
    setLastMove({ from: moved.from, to: moved.to });
    setArrows([]);
    setHintSquares([]);
    playChessSound(c.inCheck() ? 'check' : moved.captured ? 'capture' : 'move', settings.soundEnabled);

    // Check immediate game-over states
    if (c.isCheckmate()) {
      const winnerSign = c.turn() === 'w' ? -1 : 1;
      setLiveScore({ type: 'mate', value: winnerSign, delivered: true });
      const userWon = c.turn() !== selected.userColor;
      if (userWon && selected.objective === 'win') {
        setStatus('success');
        playChessSound('correct', settings.soundEnabled);
        onCompleteEndgame(selected.id);
        setCoachFeedback({
          headline: 'Endgame Tuntas! Skakmat Sempurna (+45 XP)',
          explanation: `Kamu berhasil mengeksekusi ${selected.title} dengan sangat rapi melawan Stockfish!`,
          arrows: [],
          motifTags: ['Checkmate', 'Endgame Mastered'],
          classification: 'brilliant',
        });
      } else {
        setStatus('failed');
        playChessSound('wrong', settings.soundEnabled);
        setCoachFeedback({
          headline: 'Terkena Skakmat — Coba Lagi!',
          explanation: 'Jangan menyerah, ulangi posisi ini dan gunakan tombol Hint jika butuh arah langkah.',
          arrows: [],
          motifTags: ['Retry'],
          classification: 'blunder',
        });
      }
      return true;
    }

    if (c.isDraw()) {
      setLiveScore({ type: 'cp', value: 0 });
      if (selected.objective === 'draw') {
        setStatus('success');
        playChessSound('correct', settings.soundEnabled);
        onCompleteEndgame(selected.id);
        setCoachFeedback({
          headline: 'Pertahanan Seri Berhasil! (+45 XP)',
          explanation: 'Luar biasa! Kamu berhasil menahan serangan Stockfish hingga posisi berakhir seri.',
          arrows: [],
          motifTags: ['Draw Held'],
          classification: 'great',
        });
      } else {
        setStatus('failed');
        playChessSound('wrong', settings.soundEnabled);
        setCoachFeedback({
          headline: 'Berakhir Seri (Stalemate / Pat)!',
          explanation: 'Waspadai Stalemate saat mendesak Raja lawan di tepi papan. Tekan Undo untuk memperbaiki langkah terakhir!',
          arrows: [],
          motifTags: ['Stalemate'],
          classification: 'mistake',
        });
      }
      return true;
    }

    // Live Stockfish Endgame Evaluation + Engine Reply
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setThinking(true);

    try {
      const cached = beforeEvalRef.current?.fen === fenBefore ? beforeEvalRef.current : null;
      let beforeScore = cached?.score;
      let beforeBest = cached?.bestMove;
      let beforePv = cached?.pvUci;

      if (!cached) {
        const bRes = await stockfishService.analyzePosition(fenBefore, {
          depth: 11,
          movetimeMs: 160,
          skillLevel: 20,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return true;
        beforeScore = bRes.topScore;
        beforeBest = bRes.bestMove;
        beforePv = bRes.lines[0]?.uciMoves ?? (bRes.bestMove ? [bRes.bestMove] : []);
      }

      const afterRes = await stockfishService.analyzePosition(fenAfter, {
        depth: 11,
        movetimeMs: 220,
        skillLevel: 18,
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return true;

      setLiveScore(afterRes.topScore);
      const userWinAfter = scoreToWinPercentForColor(afterRes.topScore, selected.userColor);

      // For Draw-objective endgames (Philidor, Wrong Bishop), check if survival target met cleanly
      if (selected.objective === 'draw' && nextCount >= (selected.drawTargetMoves ?? 8) && userWinAfter >= 35) {
        setThinking(false);
        setStatus('success');
        playChessSound('correct', settings.soundEnabled);
        onCompleteEndgame(selected.id);
        setCoachFeedback({
          headline: 'Pertahanan Seri Sukses! (+45 XP)',
          explanation: `Kamu bertahan solid selama ${nextCount} langkah melawan Stockfish tanpa kehilangan keseimbangan posisi!`,
          arrows: [],
          motifTags: ['Endgame Defense', 'Draw Held'],
          classification: 'great',
        });
        return true;
      }

      // Live Coach evaluation of the player's endgame technique
      const { classification, winLoss } = classifyMove({
        color: selected.userColor,
        evalBefore: beforeScore!,
        evalAfter: afterRes.topScore,
        isBook: false,
        isEngineBest: beforeBest === uci,
      });

      const threwAwayObjective =
        (selected.objective === 'win' && winLoss >= 18) ||
        (selected.objective === 'draw' && userWinAfter < 28 && winLoss >= 14);

      const fb = explainMove({
        ply: 40 + nextCount * 2,
        fenBefore,
        fenAfter,
        playedUci: uci,
        playedSan: moved.san,
        color: selected.userColor,
        classification: threwAwayObjective && classification !== 'blunder' ? 'mistake' : classification,
        evalBefore: beforeScore!,
        evalAfter: afterRes.topScore,
        bestMoveUci: beforeBest,
        pvUci: beforePv,
        refutationPvUci: afterRes.lines[0]?.uciMoves ?? (afterRes.bestMove ? [afterRes.bestMove] : []),
      });

      setThinking(false);

      if (threwAwayObjective && afterRes.bestMove) {
        playChessSound('wrong', settings.soundEnabled);
        setArrows(fb.arrows);
        setPendingBotReplyUci(afterRes.bestMove);
        setCoachFeedback({
          ...fb,
          headline:
            selected.objective === 'win'
              ? `Hati-hati! ${moved.san} Melepaskan Kemenangan Teoritis`
              : `Hati-hati! ${moved.san} Membahayakan Pertahanan Seri`,
          bestIdea: fb.bestIdea ?? `Ingat prinsip: ${selected.hintIdea}`,
        });
        return true;
      }

      setCoachFeedback(fb);
      if (afterRes.bestMove) {
        await new Promise((r) => setTimeout(r, 220));
        if (!ctrl.signal.aborted) {
          playEngineReplyUci(afterRes.bestMove);
        }
      }
    } catch {
      setThinking(false);
    }

    return true;
  };

  const handleHint = async () => {
    if (status !== 'playing' || thinking || pendingBotReplyUci) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setThinking(true);
    try {
      const curFen = chessRef.current.fen();
      const res = await stockfishService.analyzePosition(curFen, {
        depth: 12,
        movetimeMs: 250,
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted || !res.bestMove) return;
      const from = res.bestMove.slice(0, 2);
      const to = res.bestMove.slice(2, 4);
      const bestSan = uciToSan(curFen, res.bestMove) ?? res.bestMove;
      const temp = new Chess(curFen);
      temp.move({ from, to, promotion: res.bestMove[4] as PieceSymbol | undefined });

      const fb = explainMove({
        ply: 40,
        fenBefore: curFen,
        fenAfter: temp.fen(),
        playedUci: res.bestMove,
        playedSan: bestSan,
        color: selected.userColor,
        classification: 'best',
        evalBefore: res.topScore,
        evalAfter: res.topScore,
        bestMoveUci: res.bestMove,
        pvUci: res.lines[0]?.uciMoves,
      });

      setLiveScore(res.topScore);
      setHintSquares([from]);
      setArrows([{ from, to, color: 'green' }]);
      setCoachFeedback({
        ...fb,
        headline: `Hint Coach: Coba ${bestSan}`,
        explanation: `${selected.hintIdea} ${fb.explanation}`,
      });
      setThinking(false);
    } catch {
      setThinking(false);
    }
  };

  const handleUndo = () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const c = chessRef.current;
    const undone = c.undo();
    if (c.turn() !== selected.userColor) c.undo();
    if (undone) {
      setUserMovesCount((n) => Math.max(0, n - 1));
    }
    const hist = c.history({ verbose: true });
    const prev = hist[hist.length - 1];
    setLastMove(prev ? { from: prev.from, to: prev.to } : null);
    setFen(c.fen());
    setStatus('playing');
    setThinking(false);
    setPendingBotReplyUci(null);
    setArrows([]);
    setHintSquares([]);
    setCoachFeedback({
      headline: 'Langkah Dibatalkan — Coba Teknik Lebih Akurat',
      explanation: selected.hintIdea,
      arrows: [],
      motifTags: ['Retry'],
    });
    void warmEvalForTurn(c.fen(), ctrl.signal);
  };

  return (
    <div className="mx-auto max-w-[1220px] space-y-5 p-4 pb-24 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setSelected(null);
            }}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Daftar Endgame
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-white md:text-xl">{selected.title}</h1>
            <div className="text-xs font-semibold text-[#95c95e]">
              {TIER_META[selected.tier].label} •{' '}
              {selected.objective === 'win'
                ? 'Objektif: Menang (Skakmat)'
                : `Objektif: Seri (${userMovesCount}/${selected.drawTargetMoves ?? 8} langkah)`}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div className="space-y-2.5">
          <div className="flex items-stretch gap-2">
            <div className="hidden sm:flex">
              <EvalBar score={liveScore} orientation={selected.userColor} />
            </div>
            <div className="flex-1">
              <ChessBoard
                fen={fen}
                orientation={selected.userColor}
                theme={settings.boardTheme}
                interactive={status === 'playing' && !thinking && !pendingBotReplyUci}
                allowedColor={selected.userColor}
                lastMove={lastMove}
                arrows={arrows}
                hintSquares={hintSquares}
                showCoordinates={settings.showCoordinates}
                allowArrows={settings.allowArrows}
                premoveEnabled={settings.allowPremove && status === 'playing' && !pendingBotReplyUci}
                onMove={handleEndgameMove}
              />
            </div>
          </div>
          <div className="sm:hidden">
            <EvalBar score={liveScore} orientation={selected.userColor} horizontal />
          </div>
        </div>

        <div className="space-y-4">
          <CoachPanel feedback={coachFeedback} thinking={thinking} subtitle="Endgame Coach Live">
            <div className="flex flex-wrap gap-2">
              {pendingBotReplyUci ? (
                <>
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo & Perbaiki
                  </button>
                  <button
                    type="button"
                    onClick={() => playEngineReplyUci(pendingBotReplyUci)}
                    className="btn-arena-secondary rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    Tetap Lanjutkan
                  </button>
                </>
              ) : (
                <>
                  {status === 'playing' && (
                    <>
                      <button
                        type="button"
                        disabled={thinking}
                        onClick={handleHint}
                        className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-40"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        Minta Hint
                      </button>
                      <button
                        type="button"
                        disabled={thinking || userMovesCount === 0}
                        onClick={handleUndo}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-40"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        Undo
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => startEndgame(selected)}
                    className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-[#a6d973]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ulang Posisi
                  </button>
                </>
              )}
            </div>
          </CoachPanel>

          {/* Principle Checklist */}
          <div className="arena-panel space-y-2.5 rounded-2xl p-4">
            <div className="text-xs font-extrabold text-[#d2cec7]">Panduan Prinsip Endgame</div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#e2dfd9]">
              {selected.coachTips.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono-num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2a3521] text-[10px] font-extrabold text-[#95c95e]">
                    {idx + 1}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
