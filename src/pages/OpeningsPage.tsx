import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  Lightbulb,
  RotateCcw,
  Swords,
  Target,
} from 'lucide-react';
import type {
  OpeningBotSetup,
  OpeningItem,
  OpeningMoveNode,
  PieceColor,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { OPENINGS } from '../data/openings';
import { TIER_META } from '../data/lessons';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { analyzeMoveMotifs, findHangingPieces, PIECE_NAME_ID } from '../engine/coachEngine';
import { playChessSound } from '../utils/sound';

interface OpeningsPageProps {
  progress: UserProgress;
  settings: UserSettings;
  onOpeningDrilled: (openingId: string, mistakes: number) => void;
  onPracticeVsBot?: (setup: OpeningBotSetup) => void;
  onOpenInAnalysis?: (fen: string) => void;
}

function buildDrillWrongDiagnosis(
  fenBefore: string,
  wrongUci: string,
  opening: OpeningItem,
): string {
  try {
    const after = new Chess(fenBefore);
    const moved = after.move({
      from: wrongUci.slice(0, 2),
      to: wrongUci.slice(2, 4),
      promotion: wrongUci[4] as PieceSymbol | undefined,
    });
    if (!moved) {
      return `Langkah tersebut keluar dari garis utama ${opening.name}. Coba lagi atau gunakan Hint 1.`;
    }
    const hanging = findHangingPieces(after, opening.side);
    const urgent = hanging.find((h) => h.square === moved.to) ?? hanging[0];
    if (urgent) {
      return `Langkah ${moved.san} berisiko membiarkan ${PIECE_NAME_ID[urgent.piece]} di ${urgent.square} digantung tanpa penjagaan cukup! Cari langkah yang menjaga koordinasi dan sesuai rencana ${opening.name}.`;
    }
    return `${moved.san} memang langkah legal, tetapi menyimpang dari garis utama ${opening.name}. Perhatikan tujuan langkah lawan sebelumnya, atau tekan Hint 1 untuk petunjuk bidak & idenya.`;
  } catch {
    return `Langkah tersebut menyimpang dari garis utama ${opening.name}. Coba lagi atau tekan Hint 1.`;
  }
}

function buildDrillHintLevel1(
  fenBefore: string,
  expectedNode: OpeningMoveNode,
  ply: number,
): string {
  const fromSq = expectedNode.uci.slice(0, 2) as Square;
  if (expectedNode.san === 'O-O' || expectedNode.san === 'O-O-O') {
    return 'Waktunya mengamankan Raja dan mengaktifkan Benteng dengan rokade.';
  }
  try {
    const board = new Chess(fenBefore);
    const piece = board.get(fromSq);
    const pieceName = piece ? PIECE_NAME_ID[piece.type] : 'bidak';
    const copy = new Chess(fenBefore);
    const sim = copy.move({
      from: expectedNode.uci.slice(0, 2),
      to: expectedNode.uci.slice(2, 4),
      promotion: expectedNode.uci[4] as PieceSymbol | undefined,
    });
    const motifs = analyzeMoveMotifs(fenBefore, expectedNode.uci, ply + 1);
    if (sim?.captured) {
      return `Gunakan ${pieceName} di ${fromSq} untuk merebut bidak lawan dan menjaga kendali posisi.`;
    }
    if (motifs.tags.includes('Pin')) {
      return `Gerakkan ${pieceName} di ${fromSq} untuk memaku (Pin) perwira lawan secara aktif.`;
    }
    if (motifs.tags.includes('Center Control')) {
      return `Gerakkan ${pieceName} di ${fromSq} untuk merebut kendali petak pusat papan.`;
    }
    if (motifs.tags.includes('Development')) {
      return `Kembangkan ${pieceName} dari ${fromSq} ke petak aktif yang mendukung rencana pembukaan.`;
    }
    if (motifs.tags.includes('Tempo')) {
      return `Gerakkan ${pieceName} di ${fromSq} untuk menekan perwira lawan dengan tempo.`;
    }
    return `Aktifkan ${pieceName} di ${fromSq} sesuai struktur dan rencana utama pembukaan ini.`;
  } catch {
    return `Perhatikan bidak di petak ${fromSq} untuk melanjutkan garis utama.`;
  }
}

function getSrsStatus(
  openingId: string,
  progress: UserProgress,
  now: number,
): { due: boolean; label: string; badgeClass: string } {
  const dueAt = progress.openingReviewDue[openingId];
  if (dueAt === undefined) {
    return {
      due: false,
      label: 'Belum di-drill',
      badgeClass: 'bg-white/5 text-[#9c978d]',
    };
  }
  if (dueAt <= now) {
    return {
      due: true,
      label: 'Jatuh tempo ulang',
      badgeClass: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40',
    };
  }
  const daysLeft = Math.max(1, Math.ceil((dueAt - now) / 86400000));
  return {
    due: false,
    label: `Ulang dalam ${daysLeft} hr`,
    badgeClass: 'bg-[#81b64c]/15 text-[#a6d973]',
  };
}

export function OpeningsPage({
  progress,
  settings,
  onOpeningDrilled,
  onPracticeVsBot,
  onOpenInAnalysis,
}: OpeningsPageProps) {
  const [sideFilter, setSideFilter] = useState<'all' | PieceColor | 'due'>('all');
  const [selected, setSelected] = useState<OpeningItem | null>(null);
  const [viewMode, setViewMode] = useState<'explore' | 'drill'>('explore');

  // Explore state
  const [stepIdx, setStepIdx] = useState(0);

  // Drill state
  const [drillPly, setDrillPly] = useState(0);
  const [drillMistakes, setDrillMistakes] = useState(0);
  const [drillStatus, setDrillStatus] = useState<'playing' | 'wrong' | 'complete'>('playing');
  const [drillHintLevel, setDrillHintLevel] = useState<0 | 1 | 2>(0);
  const [drillWrongDetail, setDrillWrongDetail] = useState<string | null>(null);
  const [lastGoodFeedback, setLastGoodFeedback] = useState<{ san: string; idea: string } | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  const clearReplyTimer = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  };

  useEffect(() => clearReplyTimer, []);

  const now = Date.now();
  const dueCount = useMemo(
    () => OPENINGS.filter((o) => getSrsStatus(o.id, progress, now).due).length,
    [progress.openingReviewDue, now],
  );

  const list = useMemo(() => {
    if (sideFilter === 'all') return OPENINGS;
    if (sideFilter === 'due') {
      return OPENINGS.filter((o) => getSrsStatus(o.id, progress, now).due);
    }
    return OPENINGS.filter((o) => o.side === sideFilter);
  }, [sideFilter, progress.openingReviewDue, now]);

  const openItem = (op: OpeningItem, mode: 'explore' | 'drill' = 'explore') => {
    setSelected(op);
    setViewMode(mode);
    setStepIdx(1);
    startDrillFor(op);
  };

  const startDrillFor = (op: OpeningItem) => {
    clearReplyTimer();
    setDrillMistakes(0);
    setDrillStatus('playing');
    setDrillHintLevel(0);
    setDrillWrongDetail(null);
    setLastGoodFeedback(null);
    setDrillPly(op.side === 'b' ? 1 : 0);
  };

  const boardSnapshot = useMemo(() => {
    const c = new Chess();
    if (!selected) return { fen: c.fen(), lastMove: null as { from: string; to: string } | null };
    const count = viewMode === 'explore' ? stepIdx : drillPly;
    let lm: { from: string; to: string } | null = null;
    for (let i = 0; i < count && i < selected.line.length; i++) {
      const u = selected.line[i].uci;
      const m = c.move({
        from: u.slice(0, 2),
        to: u.slice(2, 4),
        promotion: u[4] as PieceSymbol | undefined,
      });
      if (m) lm = { from: m.from, to: m.to };
    }
    return { fen: c.fen(), lastMove: lm };
  }, [selected, viewMode, stepIdx, drillPly]);

  if (!selected) {
    return (
      <div className="mx-auto max-w-[1160px] space-y-6 p-4 pb-24 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              Opening Explorer & Repertoire Drill
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
              Pahami <strong className="text-white">ide strategis</strong> di balik {OPENINGS.length} pembukaan populer (Putih & Hitam), lalu latih dengan jadwal pengulangan <em>Spaced Repetition</em>.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `Semua (${OPENINGS.length})`],
                ['w', 'Putih (8)'],
                ['b', 'Hitam (8)'],
                ['due', `Perlu Diulang (${dueCount})`],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSideFilter(val)}
                className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  sideFilter === val
                    ? val === 'due'
                      ? 'bg-amber-400 text-[#1c1406]'
                      : 'bg-[#81b64c] text-[#16220a]'
                    : 'border border-[#45413c] bg-[#262522] text-[#d2cec7] hover:bg-[#383531] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <div className="arena-panel rounded-2xl p-8 text-center text-sm text-[#c4c0b9]">
            Belum ada opening yang jatuh tempo untuk diulang hari ini. Coba drill pembukaan baru dari tab <strong className="text-white">Semua</strong>!
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {list.map((op) => {
              const mastered = progress.drilledOpeningIds.includes(op.id);
              const srs = getSrsStatus(op.id, progress, now);
              return (
                <div
                  key={op.id}
                  className="arena-panel flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num rounded-md bg-[#1f1e1b] px-2 py-0.5 text-[11px] font-extrabold text-[#95c95e]">
                          {op.eco}
                        </span>
                        <span className="rounded-md bg-[#383531] px-2 py-0.5 text-[11px] font-bold text-[#e2dfd9]">
                          {op.side === 'w' ? 'Putih' : 'Hitam'}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_META[op.difficulty].badgeClass}`}>
                          {TIER_META[op.difficulty].label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${srs.badgeClass}`}>
                          <CalendarClock className="h-3 w-3" />
                          {srs.label}
                        </span>
                        {mastered && <CheckCircle2 className="h-4 w-4 text-[#95c95e]" />}
                      </div>
                    </div>
                    <h3 className="mt-3 text-base font-extrabold text-white">{op.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#c4c0b9]">{op.summary}</p>
                  </div>

                  <div className="mt-4 flex gap-2.5 border-t border-[#3a3733] pt-3.5">
                    <button
                      type="button"
                      onClick={() => openItem(op, 'explore')}
                      className="btn-arena-secondary inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
                    >
                      <Compass className="h-3.5 w-3.5 text-teal-400" />
                      Pelajari Ide
                    </button>
                    <button
                      type="button"
                      onClick={() => openItem(op, 'drill')}
                      className="btn-arena-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
                    >
                      <Target className="h-3.5 w-3.5" />
                      Mode Drill
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const currentExploreNode = stepIdx > 0 ? selected.line[stepIdx - 1] : null;
  const expectedDrillNode = selected.line[drillPly];
  const lastDrillNode = drillPly > 0 ? selected.line[drillPly - 1] : null;
  const isLastDrillNodeOpponent =
    drillPly > 0 && (drillPly - 1) % 2 !== (selected.side === 'w' ? 0 : 1);

  const handlePracticeCurrentPosition = () => {
    if (!onPracticeVsBot) return;
    const activeCount = viewMode === 'explore' ? Math.max(1, stepIdx) : Math.max(1, drillPly);
    onPracticeVsBot({
      name: selected.name,
      eco: selected.eco,
      side: selected.side,
      movesUci: selected.line.slice(0, activeCount).map((n) => n.uci),
      middlegamePlan: selected.middlegamePlan,
    });
  };

  const handleDrillMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (
      viewMode !== 'drill' ||
      drillStatus === 'complete' ||
      !expectedDrillNode ||
      replyTimerRef.current !== null
    ) {
      return false;
    }
    const uci = `${from}${to}${promotion ?? ''}`;
    if (uci !== expectedDrillNode.uci) {
      setDrillMistakes((m) => m + 1);
      setDrillWrongDetail(buildDrillWrongDiagnosis(boardSnapshot.fen, uci, selected));
      setDrillStatus('wrong');
      playChessSound('wrong', settings.soundEnabled);
      return false;
    }

    playChessSound('correct', settings.soundEnabled);
    setDrillHintLevel(0);
    setDrillWrongDetail(null);
    setLastGoodFeedback({ san: expectedDrillNode.san, idea: expectedDrillNode.idea });
    setDrillStatus('playing');

    const afterUserPly = drillPly + 1;
    if (afterUserPly >= selected.line.length) {
      setDrillPly(afterUserPly);
      setDrillStatus('complete');
      onOpeningDrilled(selected.id, drillMistakes);
      return true;
    }

    setDrillPly(afterUserPly);
    clearReplyTimer();
    replyTimerRef.current = window.setTimeout(() => {
      replyTimerRef.current = null;
      const afterOppPly = afterUserPly + 1;
      setDrillPly(afterOppPly);
      playChessSound('move', settings.soundEnabled);
      if (afterOppPly >= selected.line.length) {
        setDrillStatus('complete');
        onOpeningDrilled(selected.id, drillMistakes);
      }
    }, 360);
    return true;
  };

  const drillExplanation = (() => {
    if (drillStatus === 'complete') {
      const srsNote =
        drillMistakes === 0
          ? 'Sempurna tanpa kesalahan (+35 XP)! Jadwal ulang Spaced Repetition disetel 3–7 hari lagi.'
          : drillMistakes === 1
            ? `Bagus (${drillMistakes} kesalahan, +35 XP)! Dijadwalkan ulang besok agar ingatan makin kuat.`
            : `Selesai dengan ${drillMistakes} kesalahan (+35 XP) — ditandai "Jatuh tempo ulang" agar bisa kamu latih lagi hari ini.`;
      return `${srsNote} Rencana middlegame selanjutnya: ${selected.middlegamePlan}`;
    }
    if (drillStatus === 'wrong') {
      return (
        drillWrongDetail ??
        'Langkah ini menyimpang dari garis utama. Coba lagi atau tekan Hint 1 untuk petunjuk bidak & idenya.'
      );
    }
    if (lastDrillNode && isLastDrillNodeOpponent) {
      const moveNum = Math.ceil(drillPly / 2);
      const oppWhite = drillPly % 2 === 1;
      return `Lawan membalas ${moveNum}${oppWhite ? '.' : '...'} ${lastDrillNode.san} (${lastDrillNode.idea}) — Sekarang giliranmu merespons sesuai prinsip ${selected.name}.`;
    }
    if (lastDrillNode && !isLastDrillNodeOpponent) {
      return `Tepat! ${lastDrillNode.san}: ${lastDrillNode.idea}`;
    }
    return `Mulai garis utama ${selected.name}! ${selected.summary}`;
  })();

  const drillBestIdea = (() => {
    if (drillStatus === 'complete') return undefined;
    if (drillHintLevel === 2 && expectedDrillNode) {
      return `Hint 2 (${expectedDrillNode.san}): ${expectedDrillNode.idea}`;
    }
    if (drillHintLevel === 1 && expectedDrillNode) {
      return `Hint 1 (Ide): ${buildDrillHintLevel1(boardSnapshot.fen, expectedDrillNode, drillPly)}`;
    }
    if (drillStatus === 'wrong' && lastDrillNode && isLastDrillNodeOpponent) {
      return `Ingat tujuan lawan (${lastDrillNode.san}): ${lastDrillNode.idea}`;
    }
    if (drillStatus === 'playing' && lastGoodFeedback && isLastDrillNodeOpponent) {
      return `Langkahmu sebelumnya (${lastGoodFeedback.san}) tepat! ${lastGoodFeedback.idea}`;
    }
    return undefined;
  })();

  return (
    <div className="mx-auto max-w-[1160px] space-y-5 p-4 pb-24 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              clearReplyTimer();
              setSelected(null);
            }}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Katalog Opening
          </button>
          <div>
            <div className="font-mono-num text-xs font-bold text-[#95c95e]">
              {selected.eco} • {selected.side === 'w' ? 'Repertoire Putih' : 'Repertoire Hitam'}
            </div>
            <h1 className="text-base font-extrabold text-white md:text-lg">{selected.name}</h1>
          </div>
        </div>

        <div className="flex rounded-xl border border-[#45413c] bg-[#262522] p-1">
          <button
            type="button"
            onClick={() => {
              clearReplyTimer();
              setViewMode('explore');
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
              viewMode === 'explore' ? 'bg-[#81b64c] text-[#16220a]' : 'text-[#c4c0b9] hover:text-white'
            }`}
          >
            Eksplorasi Ide
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('drill');
              startDrillFor(selected);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
              viewMode === 'drill' ? 'bg-[#81b64c] text-[#16220a]' : 'text-[#c4c0b9] hover:text-white'
            }`}
          >
            Mode Drill
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,540px)_1fr]">
        <div className="space-y-3">
          <ChessBoard
            fen={boardSnapshot.fen}
            orientation={selected.side}
            theme={settings.boardTheme}
            interactive={viewMode === 'drill' && drillStatus !== 'complete'}
            allowedColor={selected.side}
            lastMove={boardSnapshot.lastMove}
            arrows={
              viewMode === 'explore'
                ? currentExploreNode?.arrows ?? []
                : drillHintLevel === 2 && expectedDrillNode
                  ? [{ from: expectedDrillNode.uci.slice(0, 2), to: expectedDrillNode.uci.slice(2, 4), color: 'green' }]
                  : []
            }
            hintSquares={
              viewMode === 'drill' && drillHintLevel >= 1 && expectedDrillNode
                ? [expectedDrillNode.uci.slice(0, 2)]
                : []
            }
            showCoordinates={settings.showCoordinates}
            allowArrows={settings.allowArrows}
            premoveEnabled={settings.allowPremove && viewMode === 'drill' && drillStatus !== 'complete'}
            onMove={handleDrillMove}
          />

          {viewMode === 'explore' && (
            <div className="arena-panel flex items-center justify-between rounded-2xl p-3">
              <button
                type="button"
                disabled={stepIdx <= 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="btn-arena-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <span className="font-mono-num text-xs font-semibold text-[#c4c0b9]">
                Langkah {stepIdx} / {selected.line.length}
              </span>
              <button
                type="button"
                disabled={stepIdx >= selected.line.length}
                onClick={() => setStepIdx((i) => Math.min(selected.line.length, i + 1))}
                className="btn-arena-primary inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {viewMode === 'explore' ? (
            <>
              <CoachPanel
                subtitle="Eksplorasi Opening"
                feedback={{
                  headline: currentExploreNode
                    ? `Langkah ${Math.ceil(stepIdx / 2)}${stepIdx % 2 === 1 ? '.' : '...'} ${currentExploreNode.san}`
                    : selected.name,
                  explanation: currentExploreNode ? currentExploreNode.idea : selected.summary,
                  arrows: [],
                  motifTags: [selected.eco, selected.side === 'w' ? 'Putih' : 'Hitam'],
                  classification: currentExploreNode ? 'book' : undefined,
                }}
              />

              <div className="arena-panel rounded-2xl p-4">
                <div className="mb-2.5 text-xs font-extrabold text-[#d2cec7]">
                  Urutan Garis Utama
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selected.line.map((node, i) => (
                    <button
                      key={`${node.uci}-${i}`}
                      type="button"
                      onClick={() => setStepIdx(i + 1)}
                      className={`font-mono-num rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        stepIdx === i + 1
                          ? 'bg-[#81b64c] text-[#16220a]'
                          : 'bg-[#1f1e1b] text-[#e2dfd9] hover:bg-[#383531]'
                      }`}
                    >
                      {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
                      {node.san}
                    </button>
                  ))}
                </div>
              </div>

              <div className="arena-panel space-y-3 rounded-2xl p-4 text-xs">
                <div>
                  <div className="font-extrabold text-[#95c95e]">Rencana Middlegame Khas</div>
                  <p className="mt-1 leading-relaxed text-[#d2cec7]">{selected.middlegamePlan}</p>
                </div>
                <div className="border-t border-[#3a3733] pt-3">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Jebakan Umum & Catatan Penting
                  </div>
                  <p className="mt-1 leading-relaxed text-[#d2cec7]">{selected.commonTrap}</p>
                </div>

                {(onPracticeVsBot || onOpenInAnalysis) && (
                  <div className="flex flex-wrap gap-2 border-t border-[#3a3733] pt-3">
                    {onPracticeVsBot && (
                      <button
                        type="button"
                        onClick={handlePracticeCurrentPosition}
                        className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
                      >
                        <Swords className="h-3.5 w-3.5" />
                        Latih Posisi Ini vs Bot
                      </button>
                    )}
                    {onOpenInAnalysis && (
                      <button
                        type="button"
                        onClick={() => onOpenInAnalysis(boardSnapshot.fen)}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <Cpu className="h-3.5 w-3.5 text-[#38bdf8]" />
                        Uji di Analisis Bebas
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <CoachPanel
              subtitle="Mode Drill (Spaced Repetition)"
              feedback={{
                headline:
                  drillStatus === 'complete'
                    ? `Drill ${selected.name} Tuntas!`
                    : drillStatus === 'wrong'
                      ? 'Menyimpang dari Garis Utama — Coba Lagi!'
                      : `Giliranmu (${selected.side === 'w' ? 'Putih' : 'Hitam'}) — Langkah ${Math.min(drillPly + 1, selected.line.length)}/${selected.line.length}`,
                explanation: drillExplanation,
                bestIdea: drillBestIdea,
                arrows: [],
                motifTags: ['Drill', `Kesalahan: ${drillMistakes}`],
                classification: drillStatus === 'complete' ? 'best' : drillStatus === 'wrong' ? 'mistake' : undefined,
              }}
            >
              <div className="flex flex-wrap gap-2">
                {drillStatus !== 'complete' ? (
                  <>
                    <button
                      type="button"
                      disabled={drillHintLevel >= 2}
                      onClick={() => setDrillHintLevel((h) => (h < 2 ? ((h + 1) as 0 | 1 | 2) : 2))}
                      className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-45"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      {drillHintLevel === 0
                        ? 'Hint 1: Petunjuk Ide'
                        : drillHintLevel === 1
                          ? 'Hint 2: Tampilkan Panah'
                          : 'Panah Ditampilkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startDrillFor(selected)}
                      className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ulang
                    </button>
                  </>
                ) : (
                  <>
                    {onPracticeVsBot && (
                      <button
                        type="button"
                        onClick={handlePracticeCurrentPosition}
                        className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                      >
                        <Swords className="h-3.5 w-3.5" />
                        Latih Middlegame vs Bot
                      </button>
                    )}
                    {onOpenInAnalysis && (
                      <button
                        type="button"
                        onClick={() => onOpenInAnalysis(boardSnapshot.fen)}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <Cpu className="h-3.5 w-3.5 text-[#38bdf8]" />
                        Uji di Analisis Bebas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startDrillFor(selected)}
                      className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ulangi Drill
                    </button>
                  </>
                )}
              </div>
            </CoachPanel>
          )}
        </div>
      </div>
    </div>
  );
}
