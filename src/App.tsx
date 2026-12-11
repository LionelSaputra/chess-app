import { useCallback, useEffect, useState } from 'react';
import type {
  GameReviewData,
  NavTab,
  PuzzleTheme,
  SavedGame,
  UserProgress,
  UserSettings,
} from './types/chess';
import {
  createDefaultProgress,
  localStorageRepo,
  touchDailyActivity,
} from './storage/repository';
import { LESSONS } from './data/lessons';
import { OPENINGS } from './data/openings';
import { ENDGAMES } from './data/endgames';
import { Sidebar } from './components/Sidebar';
import { DashboardPage } from './pages/DashboardPage';
import { PlayBotPage } from './pages/PlayBotPage';
import { GameReviewPage } from './pages/GameReviewPage';
import { CurriculumPage } from './pages/CurriculumPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { OpeningsPage } from './pages/OpeningsPage';
import { EndgamesPage } from './pages/EndgamesPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [reviewGameId, setReviewGameId] = useState<string | null>(null);
  const [puzzleInitialTheme, setPuzzleInitialTheme] = useState<PuzzleTheme | null>(null);
  const [progress, setProgress] = useState<UserProgress>(() => localStorageRepo.getProgress());
  const [settings, setSettings] = useState<UserSettings>(() => localStorageRepo.getSettings());
  const [games, setGames] = useState<SavedGame[]>([]);

  useEffect(() => {
    void localStorageRepo.listGames().then(setGames);
  }, []);

  const handleNavigate = useCallback((tab: NavTab, puzzleTheme?: PuzzleTheme) => {
    if (tab === 'puzzles' && puzzleTheme) {
      setPuzzleInitialTheme(puzzleTheme);
    }
    setActiveTab(tab);
  }, []);

  const updateProgress = useCallback((updater: (prev: UserProgress) => UserProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      localStorageRepo.saveProgress(next);
      return next;
    });
  }, []);

  const handleUpdateSettings = (next: UserSettings) => {
    setSettings(next);
    localStorageRepo.saveSettings(next);
  };

  const handleGameSaved = useCallback(
    async (game: SavedGame, challengeDelta = 0) => {
      await localStorageRepo.saveGame(game);
      const updatedList = await localStorageRepo.listGames();
      setGames(updatedList);

      updateProgress((prev) => {
        const rec = prev.botRecords[game.botId] ?? { wins: 0, draws: 0, losses: 0 };
        const nextRec = {
          wins: rec.wins + (game.result === 'win' ? 1 : 0),
          draws: rec.draws + (game.result === 'draw' ? 1 : 0),
          losses: rec.losses + (game.result === 'loss' ? 1 : 0),
        };
        const base = touchDailyActivity(prev, game.result === 'win' ? 35 : 20);
        return {
          ...base,
          challengeRating: Math.max(300, Math.min(2800, base.challengeRating + challengeDelta)),
          botRecords: { ...base.botRecords, [game.botId]: nextRec },
        };
      });
    },
    [updateProgress],
  );

  const handleSaveReview = useCallback(async (gameId: string, review: GameReviewData) => {
    await localStorageRepo.updateGameReview(gameId, review);
    setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, review } : g)));
  }, []);

  const handleDeleteGame = useCallback(async (gameId: string) => {
    await localStorageRepo.deleteGame(gameId);
    setGames((prev) => prev.filter((g) => g.id !== gameId));
  }, []);

  const handleOpenReview = useCallback((gameId: string) => {
    setReviewGameId(gameId);
    setActiveTab('review');
  }, []);

  const handleCompleteLesson = useCallback(
    (lessonId: string) => {
      updateProgress((prev) => {
        const already = prev.completedLessonIds.includes(lessonId);
        const base = touchDailyActivity(prev, already ? 10 : 40);
        return {
          ...base,
          completedLessonIds: already
            ? base.completedLessonIds
            : [...base.completedLessonIds, lessonId],
        };
      });
    },
    [updateProgress],
  );

  const handlePuzzleResult = useCallback(
    (puzzleId: string, puzzleRating: number, solvedCleanly: boolean) => {
      updateProgress((prev) => {
        const expected = 1 / (1 + Math.pow(10, (puzzleRating - prev.puzzleRating) / 400));
        const delta = Math.round(24 * ((solvedCleanly ? 1 : 0.35) - expected));
        const already = prev.solvedPuzzleIds.includes(puzzleId);
        const base = touchDailyActivity(prev, solvedCleanly ? 20 : 10);
        return {
          ...base,
          puzzleRating: Math.max(400, Math.min(2800, base.puzzleRating + delta)),
          puzzlesSolved: base.puzzlesSolved + 1,
          solvedPuzzleIds: already ? base.solvedPuzzleIds : [...base.solvedPuzzleIds, puzzleId],
        };
      });
    },
    [updateProgress],
  );

  const handleStreakRecord = useCallback(
    (streakCount: number) => {
      updateProgress((prev) => ({
        ...prev,
        bestPuzzleStreak: Math.max(prev.bestPuzzleStreak ?? 0, streakCount),
      }));
    },
    [updateProgress],
  );

  const handleOpeningDrilled = useCallback(
    (openingId: string, mistakes: number) => {
      updateProgress((prev) => {
        const mastered = mistakes <= 1;
        const already = prev.drilledOpeningIds.includes(openingId);
        const base = touchDailyActivity(prev, 35);
        const dayMs = 86400000;
        const nextDueAt =
          mistakes === 0
            ? Date.now() + (already ? 7 : 3) * dayMs
            : mistakes === 1
              ? Date.now() + 1 * dayMs
              : Date.now();
        return {
          ...base,
          drilledOpeningIds:
            mastered && !already ? [...base.drilledOpeningIds, openingId] : base.drilledOpeningIds,
          openingMistakes: { ...base.openingMistakes, [openingId]: mistakes },
          openingReviewDue: { ...(base.openingReviewDue ?? {}), [openingId]: nextDueAt },
        };
      });
    },
    [updateProgress],
  );

  const handleCompleteEndgame = useCallback(
    (endgameId: string) => {
      updateProgress((prev) => {
        const already = prev.completedEndgameIds.includes(endgameId);
        const base = touchDailyActivity(prev, already ? 15 : 45);
        return {
          ...base,
          completedEndgameIds: already
            ? base.completedEndgameIds
            : [...base.completedEndgameIds, endgameId],
        };
      });
    },
    [updateProgress],
  );

  return (
    <div className="flex min-h-screen bg-[#161512] text-[#f0ece4]">
      <Sidebar activeTab={activeTab} onSelect={setActiveTab} progress={progress} />

      <main className="min-w-0 flex-1 overflow-y-auto">
        {activeTab === 'dashboard' && (
          <DashboardPage
            progress={progress}
            games={games}
            totalLessons={LESSONS.length}
            totalOpenings={OPENINGS.length}
            totalEndgames={ENDGAMES.length}
            onNavigate={handleNavigate}
            onReviewGame={handleOpenReview}
          />
        )}

        {activeTab === 'play' && (
          <PlayBotPage
            settings={settings}
            progress={progress}
            onGameSaved={handleGameSaved}
            onOpenReview={handleOpenReview}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'review' && (
          <GameReviewPage
            games={games}
            initialGameId={reviewGameId}
            settings={settings}
            onSaveReview={handleSaveReview}
            onSaveDemoGame={async (demo) => {
              await localStorageRepo.saveGame(demo);
              setGames(await localStorageRepo.listGames());
            }}
            onDeleteGame={handleDeleteGame}
            onClearInitialId={() => setReviewGameId(null)}
            onOpenSettings={() => setActiveTab('settings')}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'curriculum' && (
          <CurriculumPage
            progress={progress}
            settings={settings}
            onCompleteLesson={handleCompleteLesson}
          />
        )}

        {activeTab === 'puzzles' && (
          <PuzzlesPage
            progress={progress}
            settings={settings}
            initialTheme={puzzleInitialTheme}
            onClearInitialTheme={() => setPuzzleInitialTheme(null)}
            onPuzzleResult={handlePuzzleResult}
            onStreakRecord={handleStreakRecord}
          />
        )}

        {activeTab === 'openings' && (
          <OpeningsPage
            progress={progress}
            settings={settings}
            onOpeningDrilled={handleOpeningDrilled}
          />
        )}

        {activeTab === 'endgames' && (
          <EndgamesPage
            progress={progress}
            settings={settings}
            onCompleteEndgame={handleCompleteEndgame}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onResetProgress={() => {
              const fresh = createDefaultProgress();
              setProgress(fresh);
              localStorageRepo.saveProgress(fresh);
            }}
          />
        )}
      </main>
    </div>
  );
}
