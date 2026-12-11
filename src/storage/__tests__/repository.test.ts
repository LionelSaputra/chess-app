import { describe, expect, it } from 'vitest';
import {
  createDefaultProgress,
  getPlayerTierLabel,
  localStorageRepo,
  touchDailyActivity,
} from '../repository';
import type { SavedGame } from '../../types/chess';

describe('StorageRepository & progression helpers', () => {
  it('increments streak on consecutive days and resets after a gap', () => {
    const p0 = createDefaultProgress();
    const p1 = touchDailyActivity(p0, 30, '2026-12-10');
    expect(p1.streakDays).toBe(1);
    expect(p1.xp).toBe(30);

    const p2 = touchDailyActivity(p1, 20, '2026-12-10'); // same day
    expect(p2.streakDays).toBe(1);
    expect(p2.xp).toBe(50);

    const p3 = touchDailyActivity(p2, 25, '2026-12-11'); // next day
    expect(p3.streakDays).toBe(2);

    const p4 = touchDailyActivity(p3, 10, '2026-12-14'); // missed 2 days
    expect(p4.streakDays).toBe(1);
  });

  it('maps XP and rating cleanly to Beginner–Pro tiers', () => {
    expect(getPlayerTierLabel({ ...createDefaultProgress(), xp: 0 }).label).toBe('Pemula');
    expect(getPlayerTierLabel({ ...createDefaultProgress(), xp: 300 }).label).toBe('Menengah');
    expect(getPlayerTierLabel({ ...createDefaultProgress(), xp: 800 }).label).toBe('Mahir');
    expect(getPlayerTierLabel({ ...createDefaultProgress(), xp: 1600 }).label).toBe('Pro');
  });

  it('saves, lists, and deletes games in memory fallback when IndexedDB is unavailable', async () => {
    const sample: SavedGame = {
      id: 'test-game-1',
      createdAt: 1700000000000,
      botId: 'budi-400',
      botName: 'Budi',
      botElo: 400,
      userColor: 'w',
      mode: 'coach',
      result: 'win',
      termination: 'Skakmat',
      movesUci: ['e2e4', 'e7e5'],
      movesSan: ['e4', 'e5'],
      finalFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    };

    await localStorageRepo.saveGame(sample);
    const fetched = await localStorageRepo.getGame('test-game-1');
    expect(fetched?.botName).toBe('Budi');

    const all = await localStorageRepo.listGames();
    expect(all.some((g) => g.id === 'test-game-1')).toBe(true);

    await localStorageRepo.deleteGame('test-game-1');
    expect(await localStorageRepo.getGame('test-game-1')).toBeNull();
  });
});
