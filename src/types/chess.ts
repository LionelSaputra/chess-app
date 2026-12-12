export type PieceColor = 'w' | 'b';

export type MoveClassification =
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface EngineScore {
  type: 'cp' | 'mate';
  /** Normalized from White's perspective (+ favours White, - favours Black). */
  value: number;
  /** True when checkmate has already been delivered on the board. */
  delivered?: boolean;
}

export interface PvLine {
  multipv: number;
  depth: number;
  score: EngineScore;
  uciMoves: string[];
}

export interface BoardArrow {
  from: string;
  to: string;
  color: 'green' | 'red' | 'yellow' | 'blue';
}

export interface CoachFeedback {
  headline: string;
  explanation: string;
  bestIdea?: string;
  arrows: BoardArrow[];
  motifTags: string[];
  classification?: MoveClassification;
}

export type PlayMode = 'coach' | 'challenge';
export type GameResult = 'win' | 'loss' | 'draw';

export interface PlyAnalysis {
  ply: number;
  fenBefore: string;
  fenAfter: string;
  san: string;
  uci: string;
  color: PieceColor;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  bestMoveUci: string;
  bestMoveSan?: string;
  pvUci: string[];
  secondBestGap?: number;
  classification: MoveClassification;
  accuracy: number;
  coach: CoachFeedback;
}

export interface GameReviewData {
  whiteAccuracy: number;
  blackAccuracy: number;
  estimatedElo: number;
  counts: Record<PieceColor, Record<MoveClassification, number>>;
  plies: PlyAnalysis[];
  analyzedAt: number;
}

export interface SavedGame {
  id: string;
  createdAt: number;
  botId: string;
  botName: string;
  botElo: number;
  userColor: PieceColor;
  mode: PlayMode;
  result: GameResult;
  termination: string;
  movesUci: string[];
  movesSan: string[];
  finalFen: string;
  review?: GameReviewData;
}

export interface BotProfile {
  id: string;
  name: string;
  title: string;
  elo: number;
  skillLevel: number;
  depth: number;
  movetimeMs: number;
  blunderChance: number;
  styleTag: string;
  bio: string;
  avatarText: string;
  accentClass: string;
}

export type CurriculumTier = 'pemula' | 'menengah' | 'mahir' | 'pro';

export interface LessonStep {
  id: string;
  title: string;
  fen: string;
  instruction: string;
  coachIntro: string;
  /** Accepted first moves in UCI format (e.g. "e2e4", "e7e8q"). */
  acceptedMoves: string[];
  /** Optional guided multi-ply continuation after the accepted first move: [oppReply1, userMove2, ...]. */
  followUpUci?: string[];
  /** Tailored explanations for classic trap/wrong moves keyed by UCI (e.g. "d6g6"). */
  commonWrongMoves?: Record<string, string>;
  arrows?: BoardArrow[];
  successFeedback: string;
  hintText: string;
}

export interface Lesson {
  id: string;
  tier: CurriculumTier;
  order: number;
  title: string;
  subtitle: string;
  estimatedMin: number;
  concepts: string[];
  steps: LessonStep[];
}

export type PuzzleTheme =
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'mate1'
  | 'mate2'
  | 'discovery'
  | 'endgame'
  | 'sacrifice';

export interface PuzzleItem {
  id: string;
  title: string;
  fen: string;
  /** UCI move sequence starting with the player's first move, alternating with opponent replies. */
  movesUci: string[];
  /** Opponent's triggering move right before the puzzle starts (highlighted on board). */
  setupMove?: { from: string; to: string };
  rating: number;
  themes: PuzzleTheme[];
  hint: string;
  explanation: string;
  source: 'local' | 'lichess' | 'personal';
}

export interface OpeningMoveNode {
  uci: string;
  san: string;
  idea: string;
  arrows?: BoardArrow[];
}

export type OpeningStyleTag = 'Agresif' | 'Solid' | 'Tajam' | 'Posisional' | 'Gambit';

export interface OpeningVariation {
  id: string;
  name: string;
  eco?: string;
  style: OpeningStyleTag;
  whenToUse: string;
  keyIdea: string;
  commonTrap?: string;
  pros?: string[];
  cons?: string[];
  keySquares?: string[];
  line: OpeningMoveNode[];
}

export interface OpeningItem {
  id: string;
  eco: string;
  name: string;
  side: PieceColor;
  difficulty: CurriculumTier;
  summary: string;
  middlegamePlan: string;
  commonTrap: string;
  keyGoals?: string[];
  pawnStructure?: string;
  pros?: string[];
  cons?: string[];
  keySquares?: string[];
  line: OpeningMoveNode[];
  /** Additional named variations (e.g. Giuoco Pianissimo, Evans Gambit, Fried Liver for Italian Game). */
  variations?: OpeningVariation[];
}

export interface EndgameItem {
  id: string;
  title: string;
  tier: CurriculumTier;
  fen: string;
  userColor: PieceColor;
  objective: 'win' | 'draw';
  drawTargetMoves?: number;
  principle: string;
  coachTips: string[];
  hintIdea: string;
}

export type BoardTheme = 'green' | 'wood';

export interface UserProgress {
  streakDays: number;
  lastActiveDate: string;
  puzzleRating: number;
  puzzlesSolved: number;
  bestPuzzleStreak: number;
  bestPuzzleRush: number;
  solvedPuzzleIds: string[];
  completedLessonIds: string[];
  drilledOpeningIds: string[];
  openingReviewDue: Record<string, number>;
  completedEndgameIds: string[];
  botRecords: Record<string, { wins: number; draws: number; losses: number }>;
  challengeRating: number;
  xp: number;
}

export interface UserSettings {
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  showEvalBarInCoach: boolean;
  showCoordinates: boolean;
  allowPremove: boolean;
  allowArrows: boolean;
}

export type NavTab =
  | 'dashboard'
  | 'play'
  | 'review'
  | 'analysis'
  | 'curriculum'
  | 'puzzles'
  | 'openings'
  | 'endgames'
  | 'settings';

export interface OpeningBotSetup {
  name: string;
  eco: string;
  side: PieceColor;
  movesUci: string[];
  middlegamePlan: string;
}
