import type { GameReviewData, SavedGame, UserProgress, UserSettings } from '../types/chess';

const DB_NAME = 'caturcoach_db';
const DB_VERSION = 1;
const GAMES_STORE = 'games';
const PROGRESS_KEY = 'caturcoach_progress_v1';
const SETTINGS_KEY = 'caturcoach_settings_v1';

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultProgress(): UserProgress {
  return {
    streakDays: 0,
    lastActiveDate: '',
    puzzleRating: 800,
    puzzlesSolved: 0,
    bestPuzzleStreak: 0,
    bestPuzzleRush: 0,
    solvedPuzzleIds: [],
    completedLessonIds: [],
    drilledOpeningIds: [],
    openingReviewDue: {},
    completedEndgameIds: [],
    botRecords: {},
    challengeRating: 600,
    xp: 0,
  };
}

export function createDefaultSettings(): UserSettings {
  return {
    boardTheme: 'green',
    soundEnabled: true,
    showEvalBarInCoach: true,
    showCoordinates: true,
    allowPremove: true,
    allowArrows: true,
  };
}

/** Updates streak + XP when the user finishes any learning or play activity. */
export function touchDailyActivity(progress: UserProgress, addXp: number, today = todayIsoDate()): UserProgress {
  let streakDays = progress.streakDays;
  if (progress.lastActiveDate !== today) {
    if (!progress.lastActiveDate) {
      streakDays = 1;
    } else {
      const prev = new Date(`${progress.lastActiveDate}T00:00:00`);
      const cur = new Date(`${today}T00:00:00`);
      const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86400000);
      streakDays = diffDays === 1 ? progress.streakDays + 1 : 1;
    }
  }
  return {
    ...progress,
    streakDays,
    lastActiveDate: today,
    xp: progress.xp + addXp,
  };
}

export function getPlayerTierLabel(progress: UserProgress): { label: string; nextXp: number } {
  if (progress.xp >= 1500 || progress.challengeRating >= 1900) return { label: 'Pro', nextXp: 3000 };
  if (progress.xp >= 700 || progress.challengeRating >= 1400) return { label: 'Mahir', nextXp: 1500 };
  if (progress.xp >= 250 || progress.challengeRating >= 900) return { label: 'Menengah', nextXp: 700 };
  return { label: 'Pemula', nextXp: 250 };
}

export function formatClockSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function computePuzzleRatingDelta(
  currentRating: number,
  puzzleRating: number,
  outcome: 'win' | 'loss',
): number {
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - currentRating) / 400));
  if (outcome === 'win') {
    return Math.max(1, Math.round(24 * (1 - expected)));
  }
  return Math.min(-1, Math.round(24 * (0 - expected)));
}

const memoryGames = new Map<string, SavedGame>();
let dbPromise: Promise<IDBDatabase> | null = null;

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(GAMES_STORE)) {
        const store = db.createObjectStore(GAMES_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function safeLocalGet<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function safeLocalSet<T>(key: string, value: T): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export const localStorageRepo = {
  getProgress(): UserProgress {
    return safeLocalGet(PROGRESS_KEY, createDefaultProgress());
  },

  saveProgress(progress: UserProgress): void {
    safeLocalSet(PROGRESS_KEY, progress);
  },

  getSettings(): UserSettings {
    return safeLocalGet(SETTINGS_KEY, createDefaultSettings());
  },

  saveSettings(settings: UserSettings): void {
    safeLocalSet(SETTINGS_KEY, settings);
  },

  async listGames(): Promise<SavedGame[]> {
    if (!hasIndexedDB()) {
      return Array.from(memoryGames.values()).sort((a, b) => b.createdAt - a.createdAt);
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(GAMES_STORE, 'readonly');
      const req = tx.objectStore(GAMES_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result as SavedGame[]).sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async getGame(id: string): Promise<SavedGame | null> {
    if (!hasIndexedDB()) {
      return memoryGames.get(id) ?? null;
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(GAMES_STORE, 'readonly');
      const req = tx.objectStore(GAMES_STORE).get(id);
      req.onsuccess = () => resolve((req.result as SavedGame | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  },

  async saveGame(game: SavedGame): Promise<void> {
    if (!hasIndexedDB()) {
      memoryGames.set(game.id, game);
      return;
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(GAMES_STORE, 'readwrite');
      tx.objectStore(GAMES_STORE).put(game);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async updateGameReview(id: string, review: GameReviewData): Promise<void> {
    if (!hasIndexedDB()) {
      const existing = memoryGames.get(id);
      if (existing) memoryGames.set(id, { ...existing, review });
      return;
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(GAMES_STORE, 'readwrite');
      const store = tx.objectStore(GAMES_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as SavedGame | undefined;
        if (existing) {
          store.put({ ...existing, review });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async deleteGame(id: string): Promise<void> {
    if (!hasIndexedDB()) {
      memoryGames.delete(id);
      return;
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(GAMES_STORE, 'readwrite');
      tx.objectStore(GAMES_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
