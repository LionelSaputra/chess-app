import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  BoardArrow,
  CoachFeedback,
  EngineScore,
  PieceColor,
  PvLine,
  UserSettings,
} from '../types/chess';
import { ChessBoard } from '../components/ChessBoard';
import { EvalBar } from '../components/EvalBar';
import { CoachPanel } from '../components/CoachPanel';
import { AiCoachBox } from '../components/AiCoachBox';
import { explainMove, uciSequenceToSan, uciToSan } from '../engine/coachEngine';
import { formatScore } from '../engine/moveClassifier';
import { isFenLegallyPlayable, stockfishService } from '../engine/stockfishWorker';
import { playChessSound } from '../utils/sound';

interface AnalysisBoardPageProps {
  settings: UserSettings;
  onOpenSettings: () => void;
  initialFen?: string | null;
  onClearInitialFen?: () => void;
}

interface AnalysisNode {
  fen: string;
  san?: string;
  uci?: string;
  lastMove: { from: string; to: string } | null;
}

const START_FEN = new Chess().fen();

const STUDY_PRESETS: { label: string; fen: string }[] = [
  { label: 'Posisi Awal', fen: START_FEN },
  {
    label: 'Italian Game',
    fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  },
  {
    label: 'Sicilian Najdorf',
    fen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6',
  },
  {
    label: 'Endgame Lucena',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
  },
];

const LINE_ARROW_COLORS: BoardArrow['color'][] = ['green', 'blue', 'yellow'];

export function validateAndNormalizeFen(
  rawFen: string,
): { ok: true; fen: string } | { ok: false; error: string } {
  const trimmed = rawFen.trim();
  if (!trimmed) {
    return { ok: false, error: 'Masukkan string FEN terlebih dahulu.' };
  }
  try {
    const c = new Chess(trimmed);
    const normalized = c.fen();
    if (!isFenLegallyPlayable(normalized)) {
      return {
        ok: false,
        error: 'Posisi FEN tidak legal: Raja pihak yang bukan gilirannya sudah dalam kondisi skak.',
      };
    }
    return { ok: true, fen: normalized };
  } catch {
    return {
      ok: false,
      error: 'Format FEN tidak valid. Pastikan menyalin 6 bagian FEN lengkap (posisi, giliran, rokade, dll).',
    };
  }
}

export function formatPvToSan(fen: string, uciMoves: string[], maxPlies = 6): string[] {
  return uciSequenceToSan(fen, uciMoves, maxPlies);
}

export function AnalysisBoardPage({
  settings,
  onOpenSettings,
  initialFen,
  onClearInitialFen,
}: AnalysisBoardPageProps) {
  const [history, setHistory] = useState<AnalysisNode[]>([{ fen: START_FEN, lastMove: null }]);
  const [cursor, setCursor] = useState(0);
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [engineOn, setEngineOn] = useState(true);
  const [showEngineArrows, setShowEngineArrows] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [lines, setLines] = useState<PvLine[]>([]);
  const [topScore, setTopScore] = useState<EngineScore>({ type: 'cp', value: 20 });

  const [fenInput, setFenInput] = useState(START_FEN);
  const [fenError, setFenError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const current = history[cursor] ?? history[0];

  // Sync FEN input box whenever board cursor changes
  useEffect(() => {
    setFenInput(current.fen);
    setFenError(null);
  }, [current.fen]);

  // Accept incoming FEN handoff from Puzzles or Openings
  useEffect(() => {
    if (!initialFen) return;
    const res = validateAndNormalizeFen(initialFen);
    if (res.ok) {
      setFenError(null);
      setHistory([{ fen: res.fen, lastMove: null }]);
      setCursor(0);
      setLines([]);
      setOrientation(res.fen.split(' ')[1] === 'b' ? 'b' : 'w');
    }
    onClearInitialFen?.();
  }, [initialFen, onClearInitialFen]);

  // Cleanup worker & timers on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stockfishService.cancelAll();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Keyboard navigation (Left / Right) ignoring text inputs
  useEffect(() => {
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
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursor((c) => Math.min(history.length - 1, c + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history.length]);

  // Live Stockfish 19 MultiPV 3 analysis on active FEN
  useEffect(() => {
    abortRef.current?.abort();
    if (!engineOn) {
      setAnalyzing(false);
      return;
    }

    const board = new Chess(current.fen);
    if (board.isCheckmate()) {
      const winnerSign = board.turn() === 'w' ? -1 : 1;
      setTopScore({ type: 'mate', value: winnerSign, delivered: true });
      setLines([]);
      setAnalyzing(false);
      return;
    }
    if (board.isDraw()) {
      setTopScore({ type: 'cp', value: 0 });
      setLines([]);
      setAnalyzing(false);
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLines([]);
    setAnalyzing(true);

    void stockfishService
      .analyzePosition(current.fen, {
        depth: 20,
        movetimeMs: 3000,
        multiPv: 3,
        skillLevel: 20,
        signal: ctrl.signal,
        onUpdate: (partial) => {
          if (ctrl.signal.aborted) return;
          setLines(partial.lines.slice(0, 3));
          setTopScore(partial.topScore);
        },
      })
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setLines(res.lines.slice(0, 3));
        setTopScore(res.topScore);
        setAnalyzing(false);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setAnalyzing(false);
        }
      });

    return () => {
      ctrl.abort();
    };
  }, [current.fen, engineOn]);

  const playMoveOnBoard = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n'): boolean => {
    const c = new Chess(current.fen);
    let moved;
    try {
      moved = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!moved) return false;

    const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    const nextNode: AnalysisNode = {
      fen: c.fen(),
      san: moved.san,
      uci,
      lastMove: { from: moved.from, to: moved.to },
    };

    const nextHistory = [...history.slice(0, cursor + 1), nextNode];
    setHistory(nextHistory);
    setCursor(nextHistory.length - 1);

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
    return true;
  };

  const loadRootFen = (rawFen: string) => {
    const res = validateAndNormalizeFen(rawFen);
    if (!res.ok) {
      setFenError(res.error);
      return;
    }
    setFenError(null);
    setHistory([{ fen: res.fen, lastMove: null }]);
    setCursor(0);
    setLines([]);
  };

  const handleCopyFen = async () => {
    try {
      await navigator.clipboard.writeText(current.fen);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (!engineOn || !showEngineArrows || lines.length === 0) return [];
    const seen = new Set<string>();
    const out: BoardArrow[] = [];
    for (let i = 0; i < Math.min(3, lines.length); i++) {
      const first = lines[i].uciMoves[0];
      if (!first || first.length < 4 || seen.has(first)) continue;
      seen.add(first);
      out.push({
        from: first.slice(0, 2),
        to: first.slice(2, 4),
        color: LINE_ARROW_COLORS[i] ?? 'yellow',
      });
    }
    return out;
  }, [engineOn, showEngineArrows, lines]);

  const topMoveUci = lines[0]?.uciMoves[0];
  const topMoveSan = useMemo(
    () => (topMoveUci ? uciToSan(current.fen, topMoveUci) : undefined),
    [current.fen, topMoveUci],
  );

  const coachFeedback: CoachFeedback | null = useMemo(() => {
    const board = new Chess(current.fen);
    if (board.isCheckmate()) {
      const winner = board.turn() === 'w' ? 'Hitam' : 'Putih';
      return {
        headline: `Skakmat! ${winner} Menang`,
        explanation: 'Posisi sudah berakhir dengan Skakmat. Gunakan tombol mundur untuk mengeksplorasi variasi pertahanan lain.',
        arrows: [],
        motifTags: ['Checkmate'],
        classification: 'best',
      };
    }
    if (board.isDraw()) {
      return {
        headline: 'Posisi Seri (Draw)',
        explanation: 'Permainan berakhir seri (Pat, material tidak cukup, atau aturan seri lainnya).',
        arrows: [],
        motifTags: ['Draw'],
      };
    }
    if (!engineOn || !lines[0] || !topMoveUci || !topMoveSan) return null;

    try {
      const temp = new Chess(current.fen);
      const color = temp.turn();
      const moved = temp.move({
        from: topMoveUci.slice(0, 2),
        to: topMoveUci.slice(2, 4),
        promotion: topMoveUci[4] as PieceSymbol | undefined,
      });
      if (!moved) return null;
      const fb = explainMove({
        ply: cursor + 1,
        fenBefore: current.fen,
        fenAfter: temp.fen(),
        playedUci: topMoveUci,
        playedSan: topMoveSan,
        color,
        classification: 'best',
        evalBefore: lines[0].score,
        evalAfter: lines[0].score,
        bestMoveUci: topMoveUci,
        pvUci: lines[0].uciMoves,
      });
      return {
        ...fb,
        headline: `Rekomendasi #1 Stockfish: ${topMoveSan} (${formatScore(lines[0].score)})`,
      };
    } catch {
      return null;
    }
  }, [current.fen, cursor, engineOn, lines, topMoveUci, topMoveSan]);

  const turnLabel = current.fen.split(' ')[1] === 'w' ? 'Putih' : 'Hitam';

  return (
    <div className="mx-auto max-w-[1220px] space-y-5 p-4 pb-24 md:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            <Cpu className="h-6 w-6 text-[#38bdf8]" />
            Papan Analisis Bebas (MultiPV 3)
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-[#c4c0b9] md:text-sm">
            Tempel FEN posisi apa pun atau geser kedua sisi bebas — Stockfish 19 menampilkan 3 garis terbaik secara real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEngineOn((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              engineOn
                ? 'bg-[#2a3521] text-[#a6d973] ring-1 ring-[#81b64c]'
                : 'btn-arena-secondary text-[#c4c0b9]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Engine {engineOn ? 'Aktif' : 'Nonaktif'}
          </button>
          {engineOn && (
            <button
              type="button"
              onClick={() => setShowEngineArrows((v) => !v)}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                showEngineArrows
                  ? 'bg-[#1b2d3d] text-[#7dd3fc] ring-1 ring-[#2c4c6a]'
                  : 'btn-arena-secondary text-[#c4c0b9]'
              }`}
            >
              Panah Engine: {showEngineArrows ? 'On' : 'Off'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Putar
          </button>
          <button
            type="button"
            onClick={() => loadRootFen(START_FEN)}
            className="btn-arena-secondary rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            Posisi Awal
          </button>
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
        {/* Left: Eval Bar + Board + Navigation Controls */}
        <div className="space-y-2.5">
          <div className="flex items-stretch gap-2">
            <div className="hidden sm:flex">
              <EvalBar score={topScore} orientation={orientation} />
            </div>
            <div className="flex-1">
              <ChessBoard
                fen={current.fen}
                orientation={orientation}
                theme={settings.boardTheme}
                interactive
                allowedColor="both"
                lastMove={current.lastMove}
                arrows={boardArrows}
                showCoordinates={settings.showCoordinates}
                allowArrows={settings.allowArrows}
                onMove={playMoveOnBoard}
              />
            </div>
          </div>

          <div className="sm:hidden">
            <EvalBar score={topScore} orientation={orientation} horizontal />
          </div>

          {/* Step Controls */}
          <div className="arena-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cursor <= 0}
                onClick={() => setCursor(0)}
                className="btn-arena-secondary rounded-lg p-2 disabled:opacity-35"
                title="Awal"
              >
                <ChevronFirst className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={cursor <= 0}
                onClick={() => setCursor((c) => Math.max(0, c - 1))}
                className="btn-arena-secondary rounded-lg p-2 disabled:opacity-35"
                title="Mundur (←)"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={cursor >= history.length - 1}
                onClick={() => setCursor((c) => Math.min(history.length - 1, c + 1))}
                className="btn-arena-secondary rounded-lg p-2 disabled:opacity-35"
                title="Maju (→)"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={cursor >= history.length - 1}
                onClick={() => setCursor(history.length - 1)}
                className="btn-arena-secondary rounded-lg p-2 disabled:opacity-35"
                title="Akhir"
              >
                <ChevronLast className="h-4 w-4" />
              </button>
            </div>

            <div className="font-mono-num text-xs text-[#c4c0b9]">
              Giliran: <strong className="text-white">{turnLabel}</strong> • Langkah {cursor}/
              {history.length - 1}
            </div>
          </div>

          {/* FEN Import / Copy + Presets */}
          <div className="arena-panel space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#d2cec7]">Import / Salin FEN</span>
              <div className="flex flex-wrap gap-1.5">
                {STUDY_PRESETS.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => loadRootFen(pr.fen)}
                    className="rounded-lg border border-[#45413c] bg-[#302e2b] px-2.5 py-1 text-[11px] font-bold text-[#d2cec7] transition hover:bg-[#383531] hover:text-white"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                placeholder="Tempel FEN di sini..."
                className="font-mono-num min-w-0 flex-1 rounded-xl border border-[#45413c] bg-[#1f1e1b] px-3 py-2 text-xs text-white placeholder-[#9e9a92] focus:border-[#38bdf8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => loadRootFen(fenInput)}
                className="btn-arena-primary rounded-xl px-3.5 py-2 text-xs font-extrabold"
              >
                Muat FEN
              </button>
              <button
                type="button"
                onClick={() => void handleCopyFen()}
                className="btn-arena-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold"
                title="Salin FEN aktif"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#95c95e]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            {fenError && <p className="text-xs font-semibold text-rose-400">{fenError}</p>}
          </div>
        </div>

        {/* Right: Top 3 Stockfish Lines + Coach + AI Coach + Move List */}
        <div className="flex flex-col gap-4">
          {/* Top 3 MultiPV Lines Card */}
          <div className="arena-panel space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                <Cpu className="h-4 w-4 text-[#38bdf8]" />
                Top 3 Garis Stockfish 19 (Klik untuk Mainkan)
              </div>
              {analyzing && (
                <span className="font-mono-num text-xs font-bold text-[#95c95e]">
                  {lines[0] ? `Menganalisis d${lines[0].depth}/20...` : 'Menganalisis...'}
                </span>
              )}
            </div>

            {!engineOn ? (
              <p className="rounded-xl bg-[#1f1e1b] p-3 text-xs text-[#c4c0b9]">
                Engine sedang dinonaktifkan. Klik tombol <strong className="text-white">Engine Nonaktif</strong> di kanan atas untuk melihat 3 garis terbaik.
              </p>
            ) : lines.length === 0 ? (
              <p className="rounded-xl bg-[#1f1e1b] p-3 text-xs text-[#c4c0b9]">
                {analyzing ? 'Menghitung 3 variasi terkuat...' : 'Tidak ada langkah legal lanjutan di posisi ini.'}
              </p>
            ) : (
              <div className="space-y-2">
                {lines.map((line, idx) => {
                  const sanMoves = formatPvToSan(current.fen, line.uciMoves, 6);
                  const firstUci = line.uciMoves[0];
                  const scoreText = formatScore(line.score);
                  const whiteAdv =
                    (line.score.type === 'mate' && line.score.value > 0) ||
                    (line.score.type === 'cp' && line.score.value >= 0);
                  const badgeBorder =
                    idx === 0
                      ? 'border-[#81b64c]/60'
                      : idx === 1
                        ? 'border-[#38bdf8]/50'
                        : 'border-amber-400/45';

                  return (
                    <button
                      key={line.multipv}
                      type="button"
                      disabled={!firstUci}
                      onClick={() => {
                        if (!firstUci || firstUci.length < 4) return;
                        playMoveOnBoard(
                          firstUci.slice(0, 2),
                          firstUci.slice(2, 4),
                          firstUci[4] as 'q' | 'r' | 'b' | 'n' | undefined,
                        );
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl border ${badgeBorder} bg-[#302e2b] px-3 py-2.5 text-left transition hover:bg-[#383531]`}
                    >
                      <span
                        className={`font-mono-num w-14 shrink-0 rounded-lg px-2 py-0.5 text-center text-xs font-extrabold ${
                          whiteAdv ? 'bg-[#f0ede6] text-[#1d1b18]' : 'bg-[#1f1e1b] text-white'
                        }`}
                      >
                        {scoreText}
                      </span>
                      <div className="font-mono-num min-w-0 flex-1 truncate text-xs font-semibold text-white">
                        <span className="mr-1.5 text-[11px] font-bold text-[#b5b1a9]">#{idx + 1}</span>
                        {sanMoves.join(' ')}
                      </div>
                      <span className="font-mono-num shrink-0 text-[11px] text-[#b5b1a9]">d{line.depth}</span>
                      <Play className="h-3.5 w-3.5 shrink-0 text-[#95c95e]" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Deterministic Coach Panel */}
          <CoachPanel
            feedback={coachFeedback}
            thinking={analyzing && !coachFeedback}
            subtitle="Analisis Posisi"
          />

          {/* Optional BYOK AI Coach */}
          <AiCoachBox
            context={{
              fen: current.fen,
              evalBefore: topScore,
              evalAfter: topScore,
              bestMoveUci: topMoveUci,
              bestMoveSan: topMoveSan,
              pvUci: lines[0]?.uciMoves,
              deterministicFeedback: coachFeedback,
            }}
            onOpenSettings={onOpenSettings}
          />

          {/* Clickable Variation History */}
          <div className="arena-panel rounded-2xl p-4">
            <div className="mb-2 text-xs font-extrabold text-[#d2cec7]">
              Riwayat Langkah Eksplorasi
            </div>
            {history.length <= 1 ? (
              <p className="text-xs text-[#b5b1a9]">
                Geser bidak di papan atau klik salah satu garis Stockfish di atas untuk membangun variasi.
              </p>
            ) : (
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl bg-[#1f1e1b] p-2.5">
                {history.slice(1).map((node, idx) => {
                  const plyIdx = idx + 1;
                  const active = cursor === plyIdx;
                  return (
                    <button
                      key={`${plyIdx}-${node.uci}`}
                      type="button"
                      onClick={() => setCursor(plyIdx)}
                      className={`font-mono-num rounded-lg px-2.5 py-1 text-xs transition ${
                        active
                          ? 'bg-[#2a3521] font-extrabold text-white ring-1 ring-[#81b64c]'
                          : 'text-[#d2cec7] hover:bg-[#302e2b] hover:text-white'
                      }`}
                    >
                      {plyIdx}. {node.san}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
