import { useMemo, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Lightbulb,
  RotateCcw,
  Target,
} from 'lucide-react';
import type { OpeningItem, PieceColor, UserProgress, UserSettings } from '../types/chess';
import { OPENINGS } from '../data/openings';
import { TIER_META } from '../data/lessons';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { playChessSound } from '../utils/sound';

interface OpeningsPageProps {
  progress: UserProgress;
  settings: UserSettings;
  onOpeningDrilled: (openingId: string, mistakes: number) => void;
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

export function OpeningsPage({ progress, settings, onOpeningDrilled }: OpeningsPageProps) {
  const [sideFilter, setSideFilter] = useState<'all' | PieceColor | 'due'>('all');
  const [selected, setSelected] = useState<OpeningItem | null>(null);
  const [viewMode, setViewMode] = useState<'explore' | 'drill'>('explore');

  // Explore state
  const [stepIdx, setStepIdx] = useState(0);

  // Drill state
  const [drillPly, setDrillPly] = useState(0);
  const [drillMistakes, setDrillMistakes] = useState(0);
  const [drillStatus, setDrillStatus] = useState<'playing' | 'wrong' | 'complete'>('playing');
  const [drillHint, setDrillHint] = useState(false);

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
    setDrillMistakes(0);
    setDrillStatus('playing');
    setDrillHint(false);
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
      <div className="mx-auto max-w-5xl space-y-6 p-4 pb-20 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#f0ece4]">Opening Explorer & Repertoire Drill</h1>
            <p className="mt-1 text-sm text-[#a6a29a]">
              Pahami <strong>ide strategis</strong> di balik {OPENINGS.length} pembukaan populer (Putih & Hitam), lalu latih dengan jadwal pengulangan <em>Spaced Repetition</em>.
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
                className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                  sideFilter === val
                    ? val === 'due'
                      ? 'bg-amber-500 text-[#161512]'
                      : 'bg-[#81b64c] text-[#161512]'
                    : 'bg-[#262421] text-[#c7c2b8] ring-1 ring-white/10 hover:bg-[#312e2b]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#262421] p-8 text-center text-sm text-[#a6a29a]">
            Belum ada opening yang jatuh tempo untuk diulang hari ini. Coba drill pembukaan baru dari tab <strong>Semua</strong>!
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {list.map((op) => {
              const mastered = progress.drilledOpeningIds.includes(op.id);
              const srs = getSrsStatus(op.id, progress, now);
              return (
                <div
                  key={op.id}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#262421] p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#161512] px-2 py-0.5 font-mono text-[11px] font-bold text-[#95c95e]">
                          {op.eco}
                        </span>
                        <span className="rounded bg-[#34312d] px-2 py-0.5 text-[10px] font-bold text-[#d6d1c7]">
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
                    <h3 className="mt-2.5 text-base font-extrabold text-[#f0ece4]">{op.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#b2ada3]">{op.summary}</p>
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => openItem(op, 'explore')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#34312d] px-3 py-2 text-xs font-bold text-[#f0ece4] transition hover:bg-[#413d38]"
                    >
                      <Compass className="h-3.5 w-3.5 text-teal-400" />
                      Pelajari Ide
                    </button>
                    <button
                      type="button"
                      onClick={() => openItem(op, 'drill')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#81b64c] px-3 py-2 text-xs font-extrabold text-[#161512] transition hover:bg-[#95c95e]"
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

  const handleDrillMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (viewMode !== 'drill' || drillStatus === 'complete' || !expectedDrillNode) return false;
    const uci = `${from}${to}${promotion ?? ''}`;
    if (uci !== expectedDrillNode.uci) {
      setDrillMistakes((m) => m + 1);
      setDrillStatus('wrong');
      playChessSound('wrong', settings.soundEnabled);
      return false;
    }

    playChessSound('correct', settings.soundEnabled);
    setDrillHint(false);
    setDrillStatus('playing');

    const afterUserPly = drillPly + 1;
    if (afterUserPly >= selected.line.length) {
      setDrillPly(afterUserPly);
      setDrillStatus('complete');
      onOpeningDrilled(selected.id, drillMistakes);
      return true;
    }

    setDrillPly(afterUserPly);
    window.setTimeout(() => {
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

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 pb-20 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#262421] px-3 py-1.5 text-xs font-semibold text-[#d6d1c7] ring-1 ring-white/10 hover:bg-[#312e2b]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Katalog Opening
          </button>
          <div>
            <div className="text-xs font-bold text-[#95c95e]">
              {selected.eco} • {selected.side === 'w' ? 'Repertoire Putih' : 'Repertoire Hitam'}
            </div>
            <h1 className="text-base font-extrabold text-[#f0ece4] md:text-lg">{selected.name}</h1>
          </div>
        </div>

        <div className="flex rounded-lg bg-[#262421] p-1 ring-1 ring-white/10">
          <button
            type="button"
            onClick={() => setViewMode('explore')}
            className={`rounded-md px-3 py-1.5 text-xs font-bold ${
              viewMode === 'explore' ? 'bg-[#81b64c] text-[#161512]' : 'text-[#c7c2b8]'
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
            className={`rounded-md px-3 py-1.5 text-xs font-bold ${
              viewMode === 'drill' ? 'bg-[#81b64c] text-[#161512]' : 'text-[#c7c2b8]'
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
                : drillHint && expectedDrillNode
                  ? [{ from: expectedDrillNode.uci.slice(0, 2), to: expectedDrillNode.uci.slice(2, 4), color: 'green' }]
                  : []
            }
            hintSquares={
              viewMode === 'drill' && drillHint && expectedDrillNode
                ? [expectedDrillNode.uci.slice(0, 2)]
                : []
            }
            showCoordinates={settings.showCoordinates}
            onMove={handleDrillMove}
          />

          {viewMode === 'explore' && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#262421] p-2.5">
              <button
                type="button"
                disabled={stepIdx <= 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-[#34312d] px-3 py-2 text-xs font-bold text-[#f0ece4] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <span className="text-xs font-semibold text-[#a6a29a]">
                Langkah {stepIdx} / {selected.line.length}
              </span>
              <button
                type="button"
                disabled={stepIdx >= selected.line.length}
                onClick={() => setStepIdx((i) => Math.min(selected.line.length, i + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512] disabled:opacity-40"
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

              <div className="rounded-xl border border-white/10 bg-[#262421] p-4">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
                  Urutan Garis Utama
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selected.line.map((node, i) => (
                    <button
                      key={`${node.uci}-${i}`}
                      type="button"
                      onClick={() => setStepIdx(i + 1)}
                      className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition ${
                        stepIdx === i + 1
                          ? 'bg-[#81b64c] text-[#161512]'
                          : 'bg-[#1c1a17] text-[#d6d1c7] hover:bg-white/10'
                      }`}
                    >
                      {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
                      {node.san}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/10 bg-[#262421] p-4 text-xs">
                <div>
                  <div className="font-bold text-[#95c95e]">Rencana Middlegame Khas</div>
                  <p className="mt-1 leading-relaxed text-[#d6d1c7]">{selected.middlegamePlan}</p>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Jebakan Umum & Catatan Penting
                  </div>
                  <p className="mt-1 leading-relaxed text-[#d6d1c7]">{selected.commonTrap}</p>
                </div>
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
                      ? 'Belum Sesuai Garis Utama — Coba Lagi!'
                      : `Giliranmu (${selected.side === 'w' ? 'Putih' : 'Hitam'}) — Langkah ${drillPly + 1}/${selected.line.length}`,
                explanation:
                  drillStatus === 'complete'
                    ? drillMistakes === 0
                      ? `Sempurna tanpa kesalahan (+35 XP)! Jadwal ulang Spaced Repetition disetel 3–7 hari lagi.`
                      : drillMistakes === 1
                        ? `Bagus (${drillMistakes} kesalahan, +35 XP)! Dijadwalkan ulang besok agar ingatan makin kuat.`
                        : `Selesai dengan ${drillMistakes} kesalahan (+35 XP) — ditandai "Jatuh tempo ulang" agar bisa kamu latih lagi hari ini.`
                    : drillStatus === 'wrong'
                      ? 'Ingat kembali ide pembukaan ini atau tekan Hint untuk melihat panah langkahnya.'
                      : `Mainkan langkah pembukaan ${selected.name} yang tepat di papan!`,
                bestIdea:
                  drillHint && expectedDrillNode
                    ? `Ide langkah (${expectedDrillNode.san}): ${expectedDrillNode.idea}`
                    : undefined,
                arrows: [],
                motifTags: ['Drill', `Kesalahan: ${drillMistakes}`],
                classification: drillStatus === 'complete' ? 'best' : drillStatus === 'wrong' ? 'mistake' : undefined,
              }}
            >
              <div className="flex flex-wrap gap-2">
                {drillStatus !== 'complete' ? (
                  <button
                    type="button"
                    onClick={() => setDrillHint(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    Tampilkan Hint
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => startDrillFor(selected)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ulangi Drill
                  </button>
                )}
              </div>
            </CoachPanel>
          )}
        </div>
      </div>
    </div>
  );
}
