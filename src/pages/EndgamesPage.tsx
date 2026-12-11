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
import type { BoardArrow, CoachFeedback, EndgameItem, UserProgress, UserSettings } from '../types/chess';
import { ENDGAMES } from '../data/endgames';
import { TIER_META } from '../data/lessons';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { explainMove, uciToSan } from '../engine/coachEngine';
import { scoreToWinPercentForColor } from '../engine/moveClassifier';
import { stockfishService } from '../engine/stockfishWorker';
import { playChessSound } from '../utils/sound';

interface EndgamesPageProps {
  progress: UserProgress;
  settings: UserSettings;
  onCompleteEndgame: (endgameId: string) => void;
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

  const chessRef = useRef<Chess>(new Chess());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stockfishService.cancelAll();
    };
  }, []);

  const startEndgame = (eg: EndgameItem) => {
    abortRef.current?.abort();
    const c = new Chess(eg.fen);
    chessRef.current = c;
    setSelected(eg);
    setFen(c.fen());
    setLastMove(null);
    setArrows([]);
    setHintSquares([]);
    setUserMovesCount(0);
    setThinking(false);
    setStatus('playing');
    setCoachFeedback({
      headline: `${eg.objective === 'win' ? 'Target: Menangkan Posisi!' : `Target: Pertahankan Seri (${eg.drawTargetMoves ?? 8} langkah)!`}`,
      explanation: eg.principle,
      arrows: [],
      motifTags: [TIER_META[eg.tier].label, eg.objective === 'win' ? 'Win' : 'Draw'],
    });
  };

  if (!selected) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-4 pb-20 md:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#f0ece4]">Endgame Trainer</h1>
          <p className="mt-1 text-sm text-[#a6a29a]">
            Praktikkan {ENDGAMES.length} teknik endgame terpenting dari Pemula hingga Pro secara langsung melawan Stockfish dengan panduan prinsip dari Coach.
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
                className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#262421] p-5 text-left transition hover:border-[#81b64c]/50 hover:bg-[#2c2926]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${TIER_META[eg.tier].badgeClass}`}>
                        {TIER_META[eg.tier].label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-[#34312d] px-2 py-0.5 text-[10px] font-bold text-[#d6d1c7]">
                        {eg.objective === 'win' ? (
                          <>
                            <Trophy className="h-3 w-3 text-amber-400" /> Menang
                          </>
                        ) : (
                          <>
                            <Shield className="h-3 w-3 text-sky-400" /> Seri
                          </>
                        )}
                      </span>
                    </div>
                    {done && <CheckCircle2 className="h-4 w-4 text-[#95c95e]" />}
                  </div>
                  <h3 className="mt-2.5 text-base font-extrabold text-[#f0ece4] group-hover:text-[#b4e082]">
                    {eg.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#b2ada3]">{eg.principle}</p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 border-t border-white/10 pt-2.5 text-xs font-bold text-[#95c95e]">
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

  const handleEndgameMove = async (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (status !== 'playing' || thinking) return false;
    const c = chessRef.current;
    if (c.turn() !== selected.userColor) return false;

    let moved;
    try {
      moved = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!moved) return false;

    const nextCount = userMovesCount + 1;
    setUserMovesCount(nextCount);
    setFen(c.fen());
    setLastMove({ from: moved.from, to: moved.to });
    setArrows([]);
    setHintSquares([]);
    playChessSound(c.inCheck() ? 'check' : moved.captured ? 'capture' : 'move', settings.soundEnabled);

    // Check immediate game-over states
    if (c.isCheckmate()) {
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
          explanation: 'Waspadai Stalemate saat mendesak Raja lawan di tepi papan. Ulangi posisi atau tekan Undo untuk mencari skakmat!',
          arrows: [],
          motifTags: ['Stalemate'],
          classification: 'mistake',
        });
      }
      return true;
    }

    // Engine reply
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setThinking(true);

    try {
      await new Promise((r) => setTimeout(r, 220));
      const res = await stockfishService.analyzePosition(c.fen(), {
        depth: 11,
        movetimeMs: 240,
        skillLevel: 18,
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return true;

      // For Draw-objective endgames (Philidor), check if user survived target moves while holding equal eval (>= 35% win/draw chance)
      if (selected.objective === 'draw' && nextCount >= (selected.drawTargetMoves ?? 8)) {
        const userWinPct = scoreToWinPercentForColor(res.topScore, selected.userColor);
        if (userWinPct >= 35) {
          setThinking(false);
          setStatus('success');
          playChessSound('correct', settings.soundEnabled);
          onCompleteEndgame(selected.id);
          setCoachFeedback({
            headline: 'Pertahanan Philidor Sukses! (+45 XP)',
            explanation: `Kamu bertahan solid selama ${nextCount} langkah melawan Stockfish tanpa kehilangan keseimbangan posisi!`,
            arrows: [],
            motifTags: ['Philidor Defense', 'Draw Held'],
            classification: 'great',
          });
          return true;
        }
      }

      if (res.bestMove) {
        const opp = c.move({
          from: res.bestMove.slice(0, 2),
          to: res.bestMove.slice(2, 4),
          promotion: res.bestMove[4] as PieceSymbol | undefined,
        });
        if (opp) {
          setFen(c.fen());
          setLastMove({ from: opp.from, to: opp.to });
          playChessSound(c.inCheck() ? 'check' : opp.captured ? 'capture' : 'move', settings.soundEnabled);
        }
      }

      setThinking(false);

      if (c.isCheckmate()) {
        setStatus('failed');
        playChessSound('wrong', settings.soundEnabled);
        setCoachFeedback({
          headline: 'Stockfish Menemukan Skakmat — Coba Lagi!',
          explanation: 'Gunakan tombol Ulang Posisi untuk mencoba teknik endgame ini lagi.',
          arrows: [],
          motifTags: ['Retry'],
          classification: 'blunder',
        });
      } else if (c.isDraw()) {
        if (selected.objective === 'draw') {
          setStatus('success');
          playChessSound('correct', settings.soundEnabled);
          onCompleteEndgame(selected.id);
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
      }
    } catch {
      setThinking(false);
    }

    return true;
  };

  const handleHint = async () => {
    if (status !== 'playing' || thinking) return;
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
    const c = chessRef.current;
    c.undo();
    if (c.turn() !== selected.userColor) c.undo();
    setFen(c.fen());
    setStatus('playing');
    setThinking(false);
    setArrows([]);
    setHintSquares([]);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 pb-20 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setSelected(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#262421] px-3 py-1.5 text-xs font-semibold text-[#d6d1c7] ring-1 ring-white/10 hover:bg-[#312e2b]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Daftar Endgame
          </button>
          <div>
            <div className="text-xs font-bold text-[#95c95e]">
              {TIER_META[selected.tier].label} •{' '}
              {selected.objective === 'win'
                ? 'Objektif: Menang (Skakmat)'
                : `Objektif: Seri (${userMovesCount}/${selected.drawTargetMoves ?? 8} langkah)`}
            </div>
            <h1 className="text-base font-extrabold text-[#f0ece4] md:text-lg">{selected.title}</h1>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,540px)_1fr]">
        <div>
          <ChessBoard
            fen={fen}
            orientation={selected.userColor}
            theme={settings.boardTheme}
            interactive={status === 'playing' && !thinking}
            allowedColor={selected.userColor}
            lastMove={lastMove}
            arrows={arrows}
            hintSquares={hintSquares}
            showCoordinates={settings.showCoordinates}
            onMove={handleEndgameMove}
          />
        </div>

        <div className="space-y-4">
          <CoachPanel feedback={coachFeedback} thinking={thinking} subtitle="Endgame Coach">
            <div className="flex flex-wrap gap-2">
              {status === 'playing' && (
                <>
                  <button
                    type="button"
                    disabled={thinking}
                    onClick={handleHint}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30 disabled:opacity-40"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    Minta Hint
                  </button>
                  <button
                    type="button"
                    disabled={thinking || userMovesCount === 0}
                    onClick={handleUndo}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3 py-2 text-xs font-semibold text-[#d6d1c7] hover:bg-[#413d38] disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => startEndgame(selected)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c]/20 px-3.5 py-2 text-xs font-bold text-[#a6d973] ring-1 ring-[#81b64c]/40 hover:bg-[#81b64c]/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ulang Posisi
              </button>
            </div>
          </CoachPanel>

          {/* Principle Checklist */}
          <div className="rounded-xl border border-white/10 bg-[#262421] p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
              Panduan Prinsip Endgame
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#d6d1c7]">
              {selected.coachTips.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#81b64c]/20 text-[10px] font-bold text-[#95c95e]">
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
