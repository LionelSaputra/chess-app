# Phase 1 Vertical Slice Implementation Plan — Aplikasi Belajar Catur (Pemula–Pro)

**Goal:** Build a complete, offline-ready Phase 1 Vertical Slice of the Chess.com-style Indonesian chess learning web app with all 6 pillars working end-to-end (Play vs Bot with Live Coach & Challenge, interactive Game Review with Show Moves / What-If / Retry Mistakes, 4-tier Curriculum, Curated + Lichess Daily Puzzles, Opening Explorer & Drill, and Endgame Trainer).

**Architecture:** Client-first SPA (Vite + React + TypeScript + Tailwind CSS) running `chess.js` for rules and single-threaded Stockfish WASM inside a dedicated Web Worker (`StockfishWorkerService`), a pure TypeScript `MoveClassifier` + `DeterministicCoachEngine`, and a versioned `StorageRepository` (`IndexedDB` for games/reviews + `localStorage` for progress/settings) ready for Phase 2 BYOK LLM Coach and Phase 3 PWA/content expansion.

**Tech Stack:** Vite, React, TypeScript, Tailwind CSS, `chess.js`, `stockfish` (single-threaded WASM worker asset), `lucide-react`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-chess-learning-app-design.md`

## Global Constraints
- Dark Modern Chess.com aesthetic (`#161512`, `#262421`, `#312e2b`, emerald `#81b64c`).
- All UI copy, lessons, opening notes, endgame guides, and Coach explanations in friendly Indonesian with standard international chess terms (*Fork, Pin, Skewer, Blunder, Endgame, Sicilian*, etc.).
- Local-first, zero login, zero backend required; offline failures (Lichess Daily Puzzle) degrade gracefully to bundled local content.
- Stockfish runs strictly inside a Web Worker; Selective MultiPV keeps 40-move Game Review ~12–25s.
- All static chess content (lessons, puzzles, openings, endgames) must pass automated `chess.js` legality verification.

## Review Focus
1. Promotion & special moves (castling, en passant, queen/under-promotion) work cleanly on both drag-and-drop and click-to-move boards without illegal-move crashes.
2. Fast navigation / rapid moves cancel stale Stockfish Worker requests without race conditions or stale eval arrows appearing on the wrong ply.
3. Game Review What-If exploration & Show Moves never corrupt the saved mainline `PlyAnalysis[]` and always cleanly restore the original ply on "Kembali ke Partai".
4. Offline / failed Lichess Daily Puzzle fetch never throws unhandled rejections and falls back immediately to a local puzzle with an offline badge.
5. Zero invalid FENs or unplayable moves exist across all bundled curriculum lessons, puzzles, openings, and endgames (verified by Vitest).

---

## File Structure & Tasks

1. **Scaffold & Stockfish WASM:** `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`, `public/stockfish/*`, `public/manifest.webmanifest`.
2. **Core Types, Engine, Classifier, Coach (`src/types/chess.ts`, `src/engine/stockfishWorker.ts`, `src/engine/moveClassifier.ts`, `src/engine/coachEngine.ts`, `src/data/ecoBook.ts`):**
   - Unit tests: `src/engine/__tests__/moveClassifier.test.ts`, `src/engine/__tests__/coachEngine.test.ts`.
3. **Storage, Sounds, & Interactive Board (`src/storage/repository.ts`, `src/utils/sound.ts`, `src/components/ChessBoard.tsx`, `src/components/EvalBar.tsx`, `src/components/CoachPanel.tsx`, `src/components/EvalChart.tsx`):**
   - Custom SVG/HTML board (zero GPL UI dependency) with drag & click, legal dots, last-move highlight, promotion picker, multi-color arrows, classification badges on destination square, flip board, Green/Wood themes.
   - Unit test: `src/storage/__tests__/repository.test.ts`.
4. **App Shell, Dashboard & Play vs Bot (`src/App.tsx`, `src/components/Sidebar.tsx`, `src/data/bots.ts`, `src/pages/DashboardPage.tsx`, `src/pages/PlayBotPage.tsx`):**
   - 7 character bots (400–2500+ ELO), Live Coach mode (hint, live move ideas, blunder warning + takeback) & Challenge mode (rated record, auto-save game history, CTA to Game Review).
5. **Interactive Game Review (`src/pages/GameReviewPage.tsx`, `src/engine/gameReviewer.ts`):**
   - Selective MultiPV full-game analysis with progress bar, accuracy %, summary counts, Key Moments, interactive EvalChart, keyboard nav, Show Moves PV playback, What-If free exploration with live Stockfish + Coach + Return to Game, and Retry Mistakes drill.
6. **Curriculum & Tactics Puzzles (`src/data/lessons.ts`, `src/data/puzzles.ts`, `src/services/lichessPuzzle.ts`, `src/pages/CurriculumPage.tsx`, `src/pages/PuzzlesPage.tsx`):**
   - 12 interactive lessons across 4 tiers (Pemula → Pro), 48 curated multi-theme local puzzles (600–2200) + Lichess Daily Puzzle online fetch with offline fallback.
7. **Opening Explorer & Endgame Trainer (`src/data/openings.ts`, `src/data/endgames.ts`, `src/pages/OpeningsPage.tsx`, `src/pages/EndgamesPage.tsx`):**
   - 8 popular openings with move-by-move strategic ideas & interactive Drill mode; 8 essential endgames playable live vs Stockfish with Coach guidance.
8. **Content Verification & E2E Check (`src/data/__tests__/contentValidation.test.ts`):**
   - Mechanical verification of all lessons, puzzles, openings, and endgames via `chess.js`, full `vitest run`, `npm run build`, and live browser check across all 6 pillars.
