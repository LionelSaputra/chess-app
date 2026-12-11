import type { NavTab, PuzzleTheme, SavedGame } from '../types/chess';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface MotifFrequency {
  tag: string;
  count: number;
}

export interface PhaseStats {
  phase: GamePhase;
  label: string;
  avgAccuracy: number;
  mistakes: number;
  moves: number;
}

export interface CoachRecommendation {
  title: string;
  description: string;
  ctaLabel: string;
  targetTab: NavTab;
  suggestedPuzzleTheme?: PuzzleTheme;
}

export interface PersonalCoachInsights {
  reviewedGamesCount: number;
  avgAccuracy: number;
  bestAccuracy: number;
  totalBlunders: number;
  totalMistakes: number;
  totalMisses: number;
  totalBrilliants: number;
  topWeakMotifs: MotifFrequency[];
  phaseStats: PhaseStats[];
  weakestPhase: PhaseStats | null;
  recommendation: CoachRecommendation;
}

function phaseForPly(ply: number): GamePhase {
  if (ply <= 16) return 'opening';
  if (ply <= 50) return 'middlegame';
  return 'endgame';
}

const PHASE_LABELS: Record<GamePhase, string> = {
  opening: 'Opening (Langkah 1–8)',
  middlegame: 'Middlegame (Langkah 9–25)',
  endgame: 'Endgame (Langkah 26+)',
};

function buildRecommendation(
  topMotif: string | undefined,
  weakestPhase: PhaseStats | null,
): CoachRecommendation {
  if (topMotif === 'Hanging Piece') {
    return {
      title: 'Kurangi Bidak Tak Terjaga (Hanging Piece)',
      description:
        'Kesalahan paling sering di riwayat partaimu adalah meninggalkan bidak tanpa penjaga. Biasakan cek ancaman lawan sebelum melangkah dan latih kejelian taktik dasar.',
      ctaLabel: 'Latih Puzzle Taktik',
      targetTab: 'puzzles',
      suggestedPuzzleTheme: 'fork',
    };
  }
  if (topMotif === 'Fork') {
    return {
      title: 'Perkuat Antisipasi & Eksekusi Fork',
      description:
        'Pola Fork sering menjadi titik balik dalam partaimu. Latih pengenalan posisi Kuda dan Menteri agar kamu bisa melihat garpu sebelum terjadi.',
      ctaLabel: 'Latihan Puzzle Fork',
      targetTab: 'puzzles',
      suggestedPuzzleTheme: 'fork',
    };
  }
  if (topMotif === 'Pin' || topMotif === 'Skewer') {
    return {
      title: 'Kuasai Taktik Garis Lurus (Pin & Skewer)',
      description:
        'Kamu beberapa kali melewatkan atau terkena motif Pin/Skewer. Latihan khusus tema Pin akan mempertajam penglihatan diagonal dan lajurmu.',
      ctaLabel: 'Latihan Puzzle Pin',
      targetTab: 'puzzles',
      suggestedPuzzleTheme: 'pin',
    };
  }
  if (topMotif === 'Mate Threat' || topMotif === 'Missed Mate' || topMotif === 'Back-Rank Weakness') {
    return {
      title: 'Tajamkan Pola Skakmat & Keamanan Raja',
      description:
        'Ada beberapa peluang skakmat terlewat atau ancaman baris belakang di partaimu. Latihan Mate-in-1 dan Mate-in-2 akan langsung menaikkan rasio kemenanganmu.',
      ctaLabel: 'Latihan Puzzle Mate',
      targetTab: 'puzzles',
      suggestedPuzzleTheme: 'mate2',
    };
  }

  if (weakestPhase?.phase === 'opening') {
    return {
      title: 'Perkokoh Fase Opening',
      description: `Akurasi terendahmu ada di ${weakestPhase.label} (${weakestPhase.avgAccuracy}%). Kuasai ide dasar pembukaan agar masuk middlegame dengan posisi nyaman.`,
      ctaLabel: 'Buka Opening Drill',
      targetTab: 'openings',
    };
  }
  if (weakestPhase?.phase === 'endgame') {
    return {
      title: 'Asah Teknik Konversi Endgame',
      description: `Akurasi di ${weakestPhase.label} (${weakestPhase.avgAccuracy}%) masih bisa ditingkatkan. Latih oposisi raja dan teknik Benteng di Endgame Trainer.`,
      ctaLabel: 'Latih Endgame',
      targetTab: 'endgames',
    };
  }

  return {
    title: 'Terus Asah Taktik Middlegame',
    description:
      'Akurasimu makin stabil! Perbanyak latihan kombinasi taktis dan ikuti kurikulum tingkat berikutnya untuk naik level.',
    ctaLabel: 'Lanjut Kurikulum',
    targetTab: 'curriculum',
  };
}

/** Aggregates cross-game mistakes, accuracy trends, and weakest phase across all locally reviewed games. */
export function computePersonalInsights(games: SavedGame[]): PersonalCoachInsights | null {
  const reviewed = games.filter((g) => Boolean(g.review && g.review.plies.length > 0));
  if (reviewed.length === 0) return null;

  let accSum = 0;
  let bestAccuracy = 0;
  let totalBlunders = 0;
  let totalMistakes = 0;
  let totalMisses = 0;
  let totalBrilliants = 0;

  const motifCounts = new Map<string, number>();
  const phaseBuckets: Record<GamePhase, { accSum: number; moves: number; mistakes: number }> = {
    opening: { accSum: 0, moves: 0, mistakes: 0 },
    middlegame: { accSum: 0, moves: 0, mistakes: 0 },
    endgame: { accSum: 0, moves: 0, mistakes: 0 },
  };

  for (const g of reviewed) {
    const rev = g.review!;
    const userAcc = g.userColor === 'w' ? rev.whiteAccuracy : rev.blackAccuracy;
    accSum += userAcc;
    if (userAcc > bestAccuracy) bestAccuracy = userAcc;

    const c = rev.counts[g.userColor];
    totalBlunders += c.blunder;
    totalMistakes += c.mistake;
    totalMisses += c.miss;
    totalBrilliants += c.brilliant + c.great;

    for (const p of rev.plies) {
      if (p.color !== g.userColor) continue;
      const ph = phaseForPly(p.ply);
      phaseBuckets[ph].accSum += p.accuracy;
      phaseBuckets[ph].moves += 1;

      const isBad =
        p.classification === 'blunder' ||
        p.classification === 'mistake' ||
        p.classification === 'miss';
      if (isBad) {
        phaseBuckets[ph].mistakes += 1;
        for (const tag of p.coach.motifTags) {
          if (tag === 'Book' || tag === 'Trade' || tag === 'Check') continue;
          motifCounts.set(tag, (motifCounts.get(tag) ?? 0) + 1);
        }
      }
    }
  }

  const topWeakMotifs: MotifFrequency[] = Array.from(motifCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const phaseStats: PhaseStats[] = (['opening', 'middlegame', 'endgame'] as GamePhase[])
    .filter((ph) => phaseBuckets[ph].moves > 0)
    .map((ph) => ({
      phase: ph,
      label: PHASE_LABELS[ph],
      avgAccuracy: Math.round((phaseBuckets[ph].accSum / phaseBuckets[ph].moves) * 10) / 10,
      mistakes: phaseBuckets[ph].mistakes,
      moves: phaseBuckets[ph].moves,
    }));

  const weakestPhase =
    phaseStats.length > 0
      ? [...phaseStats].sort((a, b) => a.avgAccuracy - b.avgAccuracy)[0]
      : null;

  return {
    reviewedGamesCount: reviewed.length,
    avgAccuracy: Math.round((accSum / reviewed.length) * 10) / 10,
    bestAccuracy: Math.round(bestAccuracy * 10) / 10,
    totalBlunders,
    totalMistakes,
    totalMisses,
    totalBrilliants,
    topWeakMotifs,
    phaseStats,
    weakestPhase,
    recommendation: buildRecommendation(topWeakMotifs[0]?.tag, weakestPhase),
  };
}
