---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/components/Sidebar.tsx","src/pages/DashboardPage.tsx"]
---

# Surface Brief — CaturCoach App Shell & Workspaces

- **Mode:** Operate
- **Scope:** Full application shell (`src/App.tsx`, `src/components/Sidebar.tsx`, `src/index.css`) and all 9 workspaces (`DashboardPage`, `PlayBotPage`, `GameReviewPage`, `AnalysisBoardPage`, `CurriculumPage`, `PuzzlesPage`, `OpeningsPage`, `EndgamesPage`, `SettingsPage`) plus shared interactive components (`ChessBoard`, `CoachPanel`, `BotLobby`, `PersonalInsightsCard`, `AiCoachBox`, `GameHistoryList`, `EvalBar`).
- **Audience & Job:** Self-directed Indonesian chess learners (beginner to pro) practicing daily on desktop and mobile browsers without accounts, moving fluidly between bot matches, game reviews, tactical puzzles, curriculum, openings, endgames, and free Stockfish 19 analysis.
- **Constraints:** Preserve every existing feature, Indonesian mentor copy, board color themes (`classic`, `wood`, `blue`, `tournament`), offline-first PWA behavior, and all Vitest tests.

## Direction contract

THESIS: CaturCoach replaces its flat charcoal card list with a tactile, board-first interactive chess arena where the board leads from the first viewport, Coach speaks as a warm side-by-side companion, and every primary training action feels physically pressable and immediately rewarding. It refuses passive SaaS admin grids and sterile metric-card templates.

OWN-WORLD: Deep warm-slate arena ground (`#302E2B`) anchored by a darker club rail (`#262522`) and lifted interactive surfaces (`#383531`, `#262522`) with crisp `#45413C` hairline boundaries; lively Chess.com-caliber emerald (`#81B64C` with `#537A2D` tactile bottom lip) strictly for primary playable actions, Coach sky-blue (`#38BDF8` on `#1B2D3D`) for mentor dialogue, warm amber (`#F59E0B`) for streaks/tactics, and coral-rose (`#F43F5E`) for blunders/alerts. Warm humanist UI sans (`Figtree`) paired with `JetBrains Mono` strictly for tabular ratings, evals, and algebraic notation.

STORY: On arrival, a learner immediately sees a live interactive mini-board & quick-play stage alongside their Coach's daily recommendation, clicks straight into a Bot match, Puzzle Rush, or personal blunder retry in one tap, and carries the exact same board-plus-coach spatial grammar across all 9 workspaces.

FIRST VIEWPORT: Left 228px club rail (`#262522`) with brand mark, 9 clear Indonesian navigation tabs with `lucide-react` icons, and bottom streak/ELO progress footer; mobile adapts to a compact top header plus persistent bottom navigation bar. Main Dashboard splits 500px live interactive quick-play board stage (opponent bar + playable preview board / daily tactic + player bar) on the left and a unified Coach-led Action Hub on the right (Coach dialogue banner with avatar, oversized 3D-bevel primary "Main vs Bot" trigger, 2x2 tactile mode launchers for Puzzle Rush/Taktik, Game Review, Kurikulum, Opening & Endgame, plus daily target progress bar). Below the fold: personal weakness insights and recent games table. Signature interaction: live playable Dashboard warm-up board (users can immediately make a move right on the Dashboard or jump into the daily tactic/bot) paired with tactile 3D-pressable buttons (`translate-y` press physics + sound/visual feedback).

FORM: Arena Interaktif Chess.com+ (position 1 / IMPECCABLE'S PICK on Reroll 1 grounded list, chosen by user over Assigned #4, with locked HTML sketch `.impeccable/mocks/decision/model-pick-r1.html`), `seed:b5c1803d526525f1`.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
