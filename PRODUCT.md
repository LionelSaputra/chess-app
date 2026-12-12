# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Self-directed Indonesian chess learners ranging from absolute beginners to club/pro-level players, practicing daily on desktop and mobile web browsers without creating an account or paying for a subscription.

## Product Purpose

CaturCoach helps Indonesian learners go from zero to strong club/pro play by explaining the strategic idea behind every move—combining interactive bot play, Stockfish-powered game review, tactical puzzles, structured curriculum, opening drills, endgame practice, and a free analysis board in one offline-ready workspace.

## Positioning

100% Indonesian-language, account-free, offline-first chess coaching studio powered by in-browser Stockfish 19 WASM: every move gets structured Indonesian strategic coaching (plus optional BYOK AI Coach), paired with 320 MultiPV-2 Stockfish-audited Lichess CC0 puzzles, personal blunder extraction from saved games, and interactive what-if move review.

## Operating Context

- Local-first web app and installable PWA (React 19, TypeScript, Tailwind CSS v4, Vite) storing games, ratings, streaks, and settings in browser IndexedDB and `localStorage`.
- Single-user sessions across desktop (wide split workspace: board + coaching/notation panels) and mobile (compact stacked board + bottom/drawer navigation).
- Core daily loops: Dashboard overview -> Play vs Bot (7 bots 400–2550 ELO, Live Coach or Challenge mode, premoves, right-click arrows) -> Game Review (accuracy, blunder/brilliant tags, Show Moves, What-If exploration, Retry Mistakes, PGN import) -> Tactical Puzzles (Adaptive rated ELO with -ELO penalties, 3-minute Puzzle Rush, Puzzle Streak, Personal Blunders, Daily Lichess) -> Curriculum (24 lessons), Openings, Endgames, Free Analysis Board (MultiPV 3 + FEN), and Settings (board themes, sounds, premove/arrow toggles, BYOK AI Coach with Gemini/OpenAI/Anthropic/OpenRouter/Groq/Ollama/Custom).

## Capabilities and Constraints

- All 9 workspaces and existing functional features must remain intact (no feature removals or broken flows).
- All user-facing copy stays in Bahasa Indonesia.
- User-selectable chess board color themes (`green`, `wood`) and piece readability must remain preserved and clear.
- Stockfish 19 WASM runs client-side in a Web Worker; optional network calls are limited to Lichess Daily Puzzle and user-configured BYOK LLM endpoints.
- Existing automated test suite (Vitest, including strict MultiPV-2 tactical audit) and TypeScript/Vite production build must continue to pass.

## Brand Commitments

- Name: **CaturCoach** (subtitle: *Pemula hingga Pro*).
- Language & tone: Clear, encouraging, instructive Indonesian mentoring voice.
- Redesign scope: Full visual redesign across the app shell/navigation and all 9 pages, replacing the incumbent Chess.com-style dark charcoal + lime-green look while preserving every product capability.

## Evidence on Hand

- 320 Stockfish-verified Lichess CC0 tactical puzzles across 8 tactical themes (`src/data/puzzles.ts`).
- 24 structured interactive curriculum lessons across 4 tiers (`src/data/lessons.ts`).
- Opening repertoire explorer & spaced-repetition drills (`src/data/openings.ts`), endgame trainer (`src/data/endgames.ts`), and 7 bot personas (`src/data/bots.ts`).
- Offline-ready PWA manifest & service worker (`public/manifest.webmanifest`, `public/sw.js`).
- No fabricated user testimonials, server leaderboards, or cloud sync claims.

## Product Principles

1. **Board-first clarity:** The 64 squares, legal targets, arrows, and move feedback always hold primary visual authority; chrome recedes during play and analysis.
2. **Teach the idea, not just the engine line:** Every evaluation pairs objective Stockfish truth with calm, readable Indonesian strategic explanation.
3. **Earned familiarity for daily practice:** Navigation, clocks/eval bars, move lists, and keyboard shortcuts stay fast, predictable, and effortless across all 9 tools.
4. **Offline and zero-friction by default:** Every core training mode works immediately in the browser without login gates or network dependencies.
5. **Respectful density across desktop and mobile:** Desktop surfaces keep board + coach + move ledger visible together without awkward scrolling; mobile adapts structurally without hiding core controls.
