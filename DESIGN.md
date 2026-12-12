---
name: CaturCoach
description: Tactile, board-first Indonesian chess coaching arena with warm club-slate surfaces, 3D-bevel emerald actions, and a sky-blue mentor companion.
colors:
  club-emerald: "#81b64c"
  club-emerald-hover: "#91c65b"
  club-emerald-lip: "#537a2d"
  club-emerald-ink: "#16220a"
  club-emerald-text: "#95c95e"
  coach-sky: "#38bdf8"
  coach-slate: "#1b2d3d"
  coach-border: "#2c4c6a"
  coach-ink: "#e4effa"
  tactic-amber: "#f59e0b"
  tactic-amber-fill: "#e29216"
  tactic-amber-lip: "#9a5c07"
  tactic-amber-ink: "#1c1406"
  blunder-rose: "#f43f5e"
  brilliant-teal: "#26c2a3"
  arena-ground: "#302e2b"
  club-rail: "#262522"
  arena-surface: "#383531"
  arena-surface-hover: "#423e39"
  arena-inset: "#1f1e1b"
  arena-border: "#45413c"
  panel-border: "#3f3c37"
  arena-ink: "#f8f7f4"
  arena-ink-muted: "#c4c0b9"
  arena-ink-subtle: "#9e9a92"
  eval-ivory: "#f0ede6"
  board-green-light: "#eeeed2"
  board-green-dark: "#769656"
  board-wood-light: "#f0d9b5"
  board-wood-dark: "#b58863"
typography:
  headline:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "0em"
  label:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "0.01em"
  mono-num:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0em"
    fontFeature: "\"tnum\""
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  page-desktop: "28px"
  rail-width: "228px"
components:
  button-primary:
    backgroundColor: "{colors.club-emerald}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.club-emerald-hover}"
  button-secondary:
    backgroundColor: "{colors.arena-surface}"
    textColor: "{colors.arena-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
  button-secondary-hover:
    backgroundColor: "{colors.arena-surface-hover}"
  button-amber:
    backgroundColor: "{colors.tactic-amber-fill}"
    textColor: "{colors.tactic-amber-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "8px 14px"
  button-amber-hover:
    backgroundColor: "#f0a429"
  button-danger:
    backgroundColor: "rgba(244, 63, 94, 0.15)"
    textColor: "#fda4af"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "8px 14px"
  panel-arena:
    backgroundColor: "{colors.club-rail}"
    textColor: "{colors.arena-ink}"
    rounded: "{rounded.xl}"
    padding: "16px"
  tile-launcher:
    backgroundColor: "{colors.club-rail}"
    textColor: "{colors.arena-ink}"
    rounded: "{rounded.xl}"
    padding: "16px"
  tile-launcher-hover:
    backgroundColor: "{colors.arena-surface}"
  coach-callout:
    backgroundColor: "{colors.coach-slate}"
    textColor: "{colors.coach-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "14px 16px"
  input-inset:
    backgroundColor: "{colors.arena-inset}"
    textColor: "{colors.arena-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  chip-filter:
    backgroundColor: "{colors.club-rail}"
    textColor: "{colors.arena-ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  chip-filter-active:
    backgroundColor: "{colors.club-emerald}"
    textColor: "{colors.club-emerald-ink}"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.arena-ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
  nav-item-active:
    backgroundColor: "{colors.arena-surface}"
    textColor: "{colors.arena-ink}"
---

# Design System: CaturCoach

## Overview

**Creative North Star: "The Tactile Chess Club Studio"**

CaturCoach is a warm, board-first chess training arena built for daily Indonesian self-study without logins or subscription walls. Its atmosphere draws from an evening club table rather than a cold SaaS dashboard: deep warm-slate grounds let the 64-square board hold unmistakable visual authority, while a dedicated side-by-side Coach companion translates Stockfish 19 truth into calm, encouraging Bahasa Indonesia guidance.

Every primary interaction is engineered to feel physically pressable and immediately rewarding. Playable actions carry a 3D bottom-lip bevel that compresses on press, tactical tiles hover slightly upward before snapping down, and move notation, ELO ratings, and clocks lock into crisp tabular monospace columns. Surfaces stay flat and un-nested so learners scan board, Coach, and notation in a single glance across desktop and mobile.

**Key Characteristics:**
- Board-first spatial authority across every training workspace, including a live interactive warm-up board on the Dashboard.
- Warm brown-charcoal tonal steps anchored by crisp hairline borders rather than cold blue-gray chrome.
- Tactile 3D bottom-lip press physics on primary actions, secondary buttons, amber hint triggers, and mode launcher tiles.
- Strict semantic separation between Club Emerald (playable triggers), Coach Sky (mentor voice), Tactic Amber (streaks and hints), and Blunder Rose (errors and destructive actions).
- Self-hosted humanist sans (`Figtree`) paired with tabular `JetBrains Mono` for ratings, evaluations, clocks, and algebraic moves.

## Colors

A warm dark-slate foundation paired with four disciplined semantic accents so the chessboard, playable triggers, mentor dialogue, and tactical alerts never compete for attention.

### Primary
- **Club Emerald** (`#81b64c`): Reserved strictly for primary playable actions (Start Match, Main vs Bot, Next Puzzle, Load FEN, Save Config), active filter chips, progress fills, and the knight brand emblem.
- **Club Emerald Hover** (`#91c65b`): Brighter hover fill for primary 3D-bevel buttons.
- **Club Emerald Lip** (`#537a2d`): 4px bottom bevel edge beneath primary emerald buttons and the brand mark, creating physical push depth.
- **Club Emerald Ink** (`#16220a`): Deep forest-black text used on solid emerald pills, brand marks, and player avatars for high-legibility dark-on-green contrast.
- **Club Emerald Text** (`#95c95e`): Lifted emerald ink used for readable green labels, active navigation icons, ELO badges, and inline action links on dark warm-slate surfaces.

### Secondary
- **Coach Sky** (`#38bdf8`): Accent icon badge, mentor highlights, and AI Coach identifiers that visually separate Coach voice from engine/gameplay buttons.
- **Coach Slate** (`#1b2d3d`): Deep muted navy surface dedicated exclusively to Coach dialogue banners, "best idea" callout boxes, and Personal Insights recommendation panels.
- **Coach Border** (`#2c4c6a`): 1px structural outline framing Coach Slate callouts and mentor avatar badges.
- **Coach Ink** (`#e4effa`): Soft sky-tinted off-white copy used inside Coach Slate callouts for comfortable extended reading.

### Tertiary
- **Tactic Amber** (`#f59e0b`): Streak flames, Puzzle Rush highlights, daily challenge indicators, and warning/mistake accents.
- **Tactic Amber Fill** (`#e29216`): Button fill for tactical Hint and Puzzle Streak restart actions, paired with **Tactic Amber Lip** (`#9a5c07`) on the 4px bottom edge and **Tactic Amber Ink** (`#1c1406`) for crisp dark lettering.
- **Blunder Rose** (`#f43f5e`): Reserved for blunders, resignation, reveal-solution penalties, negative rating deltas, and destructive progress resets (used at 15–20% tint fills with light rose text on dark panels).
- **Brilliant Teal** (`#26c2a3`): Move-classification accent for Brilliant (`!!`) tactical moves and top-tier accuracy counts.

### Neutral
- **Arena Ground** (`#302e2b`): Primary viewport canvas behind every workspace, progress footer cards, and unselected toggle pills.
- **Club Rail** (`#262522`): Deeper warm charcoal used for the 228px desktop sidebar, mobile sticky chrome, `.arena-panel` cards, player bars, and Dashboard launcher tiles.
- **Arena Surface** (`#383531`): Lifted interactive neutral for active navigation rows, secondary buttons, motif `#tag` chips, and tile hover states, stepping to **Arena Surface Hover** (`#423e39`) on hover.
- **Arena Inset** (`#1f1e1b`): Recessed dark well for text inputs, algebraic move notation lists, digital chess clocks, rating badges, and progress bar tracks.
- **Arena Border** (`#45413c`): Primary 1px hairline outline for inputs, tiles, filter pills, and secondary controls; paired with **Panel Border** (`#3f3c37`) on larger panels and player bars.
- **Arena Ink** (`#f8f7f4`): Warm off-white primary text, stepped down to **Arena Ink Muted** (`#c4c0b9`) for secondary copy and **Arena Ink Subtle** (`#9e9a92`) for placeholders, inactive rail icons, and move numbers.
- **Eval Ivory** (`#f0ede6`): Bright warm ivory reserved for the White half of the Stockfish EvalBar and White-advantage MultiPV evaluation badges.
- **Shipped Board Themes**: Classic Green (`#eeeed2` light / `#769656` dark) and Warm Wood (`#f0d9b5` light / `#b58863` dark), selectable in Settings.

### Named Rules
**The Four-Voice Accent Rule.** Club Emerald (`#81b64c`) belongs to playable actions and progress, Coach Sky (`#38bdf8` on `#1b2d3d`) belongs exclusively to mentor voice, Tactic Amber (`#f59e0b` / `#e29216`) belongs to hints and streaks, and Blunder Rose (`#f43f5e`) belongs to errors and destructive actions. Never swap these meanings across pages.

**The Warm Neutral Lock Rule.** Every structural dark surface stays on the warm brown-slate hue axis (`#1f1e1b` → `#262522` → `#302e2b` → `#383531` → `#423e39`). Cool blue-slate is reserved strictly for Coach Slate (`#1b2d3d`) so Coach callouts register instantly as a distinct voice.

## Typography

**UI / Heading Font:** Figtree (self-hosted variable `.woff2`, weights 300–900, fallback `system-ui, -apple-system, sans-serif`)
**Numeric / Notation Font:** JetBrains Mono (self-hosted variable `.woff2`, weights 400–700, fallback `ui-monospace, monospace`)

**Character:** Figtree brings friendly, geometric-humanist clarity that reads effortlessly in Bahasa Indonesia at compact training densities, while heavy 800-weight headings give buttons and section titles unmistakable club-board confidence. JetBrains Mono enforces strict tabular alignment wherever numbers or chess coordinates change dynamically.

### Hierarchy
- **Headline** (800, 24px–30px / `1.5rem`–`1.875rem`, line-height 1.2, tracking `-0.025em`): Page-level titles on sub-workspaces (`Main vs Bot`, `Pengaturan`, `Puzzle Taktik`, `Analisis Bebas`). No decorative uppercase kickers precede headlines.
- **Title** (800, 16px–21px / `1rem`–`1.3125rem`, line-height 1.3, tracking `-0.015em`): Dashboard Coach greeting (`17px–18px`), oversized primary CTA title (`18px–21px`), section headers (`16px`), and launcher tile headings (`16px`).
- **Body** (400–500, 14px / `0.875rem`, line-height 1.625): Coach strategic explanations, page introductions, and empty-state guidance, constrained to comfortable widths (`max-w-2xl` / ~65ch) on wide viewports. Dense secondary captions step down to `12px` (`0.75rem`, line-height 1.5).
- **Label** (700–800, 12px–14px / `0.75rem`–`0.875rem`, line-height 1.33): Navigation tabs (`14px`, weight 700), tactile buttons, filter pills, form labels, and player bars (`12px`–`14px`, weight 700–800). Table headers use `11px` uppercase with `0.05em` tracking.
- **Mono Num** (600–800, 11px–14px / `0.6875rem`–`0.875rem`, line-height 1.4, `font-variant-numeric: tabular-nums`): ELO ratings, accuracy percentages, XP/streak counters, countdown clocks, MultiPV evaluations (`+1.4`, `M3`), algebraic SAN moves, and FEN strings.

### Named Rules
**The Tabular Notation Rule.** Every ELO number, clock timer, evaluation score, accuracy percentage, ply count, and algebraic move uses JetBrains Mono with `tabular-nums` so columns never jitter during live Stockfish updates or clock ticks.

**The No-Kicker Headline Rule.** Workspace headers open directly with a clear bold Indonesian title and a concise one-line subtitle when helpful; never stack decorative uppercase eyebrow labels above page or card titles.

## Layout

CaturCoach uses a persistent application shell (`min-h-screen`) pairing a fixed-width desktop club rail (`228px`) with a fluid scrolling workspace (`flex-1 min-w-0`). Workspaces center inside comfortable maximum widths (`1220px` on Dashboard, `1160px` on Bot Lobby and board workspaces, `768px` on Settings) with responsive outer padding (`14px` on narrow phones, `20px` on `sm` ≥640px, `28px` on `md` ≥768px) and `96px` bottom clearance (`pb-24`) so mobile content never hides behind the persistent bottom navigation bar.

Every play and training surface shares the same split-stage grammar on desktop (`lg` ≥1024px): a primary chessboard column on the left (`500px` on Dashboard, `minmax(0, 540px)` on Play vs Bot, Puzzles, Game Review, and Analysis Board) paired with a flexible (`1fr`) Coach, control, and notation stack on the right, separated by a `20px`–`24px` gutter. Below `1024px`, the layout stacks vertically while preserving immediate access to the board: on the Dashboard, explicit CSS grid placement keeps the Coach banner, primary "Main vs Bot" CTA, and a compact `348px`-capped live warm-up board visible together inside the mobile first viewport.

Spacing follows a 4px rhythm anchored on five core stops: `8px` between tightly coupled buttons and chips, `12px` within card stacks and grid tiles, `16px` standard card padding and panel gaps, `20px`–`24px` between major sections and workspace columns, and `28px` desktop page inset.

## Elevation & Depth

CaturCoach uses a hybrid depth model combining warm tonal layering, tactile 3D bottom-lip bevels, and grounded dark ambient shadows. Panels step darker against the `#302e2b` arena ground (`#262522` for containers, `#1f1e1b` for recessed wells like inputs and move lists) rather than floating on bright borders, while interactive buttons and launcher tiles declare affordance through solid 3px–4px bottom edges that physically compress on `:active`.

### Shadow Vocabulary
- **Panel Ground** (`box-shadow: 0 10px 26px rgba(0, 0, 0, 0.24)`): Anchors major `.arena-panel` workspace containers against the warm-slate ground.
- **Primary Button Drop** (`box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28)`): Grounds 3D-bevel primary emerald buttons (and `0 6px 16px rgba(0, 0, 0, 0.25)` on amber buttons).
- **Secondary Button Drop** (`box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2)`): Subtle grounding under neutral interactive controls.
- **Launcher Tile Drop** (`box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18)`): Supports interactive mode cards on the Dashboard.
- **Board Stage Lift** (`box-shadow: 0 14px 34px rgba(0, 0, 0, 0.4)`): Deepest shadow in the system, reserved for the primary 64-square chessboard so it holds clear focal priority over surrounding panels.

### Named Rules
**The Tactile Lip Rule.** Pressable action surfaces (`.btn-arena-primary`, `.btn-arena-amber`, `.btn-arena-secondary`, `.arena-tile`, and the brand mark) use a darker 3px–4px solid bottom border (`border-bottom`) paired with `translateY(1px–2px)` press compression on `:active` (120ms `cubic-bezier(0.22, 1, 0.36, 1)`). Static panels never carry a bottom lip.

**The Flat-Interior Rule.** Never nest elevated `.arena-panel` cards inside another `.arena-panel`. Sub-sections inside a panel use 1px `#3a3733` dividers, recessed `#1f1e1b` wells, or a single Coach Slate callout box.

## Shapes

The form language pairs softly rounded modular containers with a crisp, un-ornamented chessboard stage:
- **Small badges & tags (6px radius):** Result pills (`Menang`, `Kalah`, `Seri`), Coach `#motif` tags, and theme preview grids.
- **Compact controls & chrome (8px radius):** Board toolbar buttons, digital clocks, EvalBar tracks, small avatars, and mobile bottom-nav buttons.
- **Standard interactive elements (12px radius):** Primary and secondary buttons, sidebar nav items, text inputs, player bars above/below the board, and Bot Lobby option selectors.
- **Major panels & tiles (16px radius):** `.arena-panel` workspace cards, `.arena-tile` Dashboard launchers, Coach companion banner, and oversized primary CTA.
- **Pills & progress tracks (9999px radius):** Puzzle theme filter chips, move classification badges, AI quick-question chips, and XP/accuracy progress bars.
- **Borders & focus:** Structural hairlines stay 1px (`#45413c` or `#3f3c37`). Selected option cards reinforce state with a 1px `#81b64c` border and matching 1px ring over a muted olive-charcoal tint (`#2a3521`). Global keyboard `:focus-visible` uses a crisp `2px solid #81b64c` outline with `2px` offset.

## Components

Every component prioritizes immediate physical clarity—distinct rest, hover, active, and selected states with zero ambiguous flat rectangles.

### Buttons
- **Shape:** Generously rounded controls (`12px` radius; `16px` on the Dashboard hero CTA) with solid 3px–4px bottom bevel lips.
- **Primary (`.btn-arena-primary`):** Club Emerald fill (`#81b64c`), white 800-weight label, 4px Club Emerald Lip (`#537a2d`), and `10px 16px` standard padding (`16px 20px` on the Dashboard hero trigger). Hover lifts to `#91c65b` (140ms ease); active compresses downward (`translateY(2px)`) while shrinking the bottom lip from `4px` to `2px` (120ms `cubic-bezier(0.22, 1, 0.36, 1)`). Disabled drops to 40% opacity without press animation.
- **Secondary (`.btn-arena-secondary`):** Arena Surface fill (`#383531`), `#f8f7f4` 700-weight label, 1px `#4c4842` border, 3px `#1f1e1b` bottom lip, `8px 14px` to `10px 14px` padding. Hover shifts to `#423e39` and `#5c5750` border; active shifts `translateY(1px)`.
- **Amber Tactical (`.btn-arena-amber`):** Tactic Amber Fill (`#e29216`), dark `#1c1406` 800-weight label, 4px `#9a5c07` lip; hover brightens to `#f0a429`, active presses `translateY(2px)`. Used for Hint triggers and Puzzle Streak restarts.
- **Danger / Destructive:** Translucent rose tint (`rgba(244, 63, 94, 0.15)`), 1px `rgba(244, 63, 94, 0.4)` border, light rose text (`#fda4af`), brightening to 25% tint on hover (used for Resign, Reveal Solution, and Reset Progress).

### Chips
- **Style:** Full pills (`9999px` radius), `6px 14px` padding, `12px` 800-weight text. Unselected filter chips sit on `#262522` with 1px `#45413c` border and `#d2cec7` ink, brightening to `#383531` on hover.
- **State:** Active standard filters flip to solid Club Emerald (`#81b64c`) with Club Emerald Ink (`#16220a`). Personal-blunder filter chips invert to rose (`#fb7185` with `#1d0c10` ink). AI Coach quick-question chips use `#302e2b` with 1px `#45413c` border and `11px` semibold copy. Move classification badges pair 15%–20% tinted backgrounds with matching 40%–50% borders and chess symbols (`!!`, `!`, `★`, `?!`, `?`, `??`).

### Cards / Containers
- **Corner Style:** Soft modular panels (`16px` radius).
- **Background:** Club Rail (`#262522`) on `.arena-panel` cards and Dashboard `.arena-tile` launchers; Coach Slate (`#1b2d3d`) on dedicated Coach callouts.
- **Shadow Strategy:** Panel Ground shadow on static `.arena-panel` cards; Launcher Tile Drop + 4px `#1b1a18` bottom lip on clickable `.arena-tile` cards, which lift `translateY(-1px)` on hover (`#383531` fill, `#5b564f` border) and press `translateY(1px)` on active.
- **Border:** 1px `#3f3c37` on `.arena-panel`; 1px `#45413c` on `.arena-tile`; 1px `#2c4c6a` on Coach Slate callouts.
- **Internal Padding:** `16px` (`p-4`) on active workspace panels and tiles; `20px` (`p-5`) on full-width Dashboard, Bot Lobby, and Settings sections.

### Inputs / Fields
- **Style:** Recessed Arena Inset well (`#1f1e1b`), 1px `#45413c` border, `12px` radius, `8px 12px` padding, `12px` `#f8f7f4` text (`JetBrains Mono` for FEN inputs) with `#9e9a92`–`#a8a49c` placeholder text. Checkboxes use native controls tinted with `accent-color: #81b64c`.
- **Focus:** Border shifts cleanly to Club Emerald (`#81b64c`) on settings/AI inputs or Coach Sky (`#38bdf8`) on the Analysis FEN bar, removing default outline in favor of high-contrast border emphasis.
- **Error / Disabled:** Validation errors display directly below in `12px` semibold rose text; disabled inputs drop interactivity and dim alongside paired submit buttons.

### Navigation
- **Desktop Club Rail (`md` ≥768px):** Fixed `228px` left column on `#262522` with a 1px `#3c3935` right divider. Opens with the 40px Club Emerald knight mark and `CaturCoach` wordmark (`17px` extrabold + `11px` muted subtitle), followed by 9 vertical `14px` bold navigation buttons (`12px` radius, `10px 12px` padding) with 18px `lucide-react` icons. Active tabs lift to `#383531` with white ink, 1px `#4f4b45` ring, and a section-colored icon; inactive tabs use `#c3bfb8` text and `#9e9a92` icons, warming to `#312e2b` on hover. Anchored at the bottom by a compact `#302e2b` tier/streak/XP/ELO progress card.
- **Mobile Navigation (`<768px`):** Sticky translucent top brand bar (`#262522/95` with backdrop blur) displaying brand mark, offline pill when offline, streak chip, and puzzle ELO pill; paired with a fixed 5-column bottom bar (`Beranda`, `Bot`, `Puzzle`, `Review`, `Lainnya`) where `Lainnya` opens a grounded `#262522` 2-column bottom sheet (`16px` radius) housing the remaining 5 workspaces.

### Chessboard Stage & EvalBar
The visual centerpiece of every training screen. The 64-square board sits between slim `#262522` player bars (`12px` radius, `1px #3f3c37` border) showing avatar, name, tabular rating, and optional `#1f1e1b` digital clock. When Stockfish evaluation is active, a `28px`-wide vertical `EvalBar` (`8px` radius, `#262522` Black fill vs `#f0ede6` Ivory White fill, `300ms` smooth height transition, `9px` tabular score label) docks `8px` to the left of the board on `sm+` viewports and converts into a `20px`-tall horizontal bar underneath on narrow phones.

### Coach Companion Panel
A persistent mentor container (`.arena-panel` on active workspaces, or a direct `#1b2d3d` banner on the Dashboard) led by a `44px` Coach Sky (`#38bdf8`) graduation-cap avatar badge (`12px` radius, `#0c1e2e` ink). Displays the `Coach Catur` header, optional move-classification pill, 800-weight Indonesian headline, readable `14px` strategic explanation, optional recessed `#1b2d3d` best-idea lightbulb callout, `#383531` motif tags, and a divider-separated bottom slot for contextual actions (Hint, Undo, Retry Blunder, Next Puzzle).

## Do's and Don'ts

### Do:
- **Do** lead every training workspace with the live chessboard and keep the Coach companion directly beside it on desktop (`≥1024px`).
- **Do** reserve `.btn-arena-primary` (`#81b64c` + `#537a2d` 4px lip) for the single dominant forward action in each panel or stage.
- **Do** apply `JetBrains Mono` with `tabular-nums` (`.font-mono-num`) to every ELO score, clock, evaluation bar label, accuracy metric, and algebraic move list.
- **Do** use warm `#1f1e1b` recessed wells and 1px `#3a3733` dividers inside `.arena-panel` containers instead of stacking cards inside cards.
- **Do** use crisp `lucide-react` vector icons paired with clear Bahasa Indonesia labels across navigation, launchers, and action controls.

### Don't:
- **Don't** introduce cold blue-gray neutral panels (`slate-*` or `gray-*`); reserve cool slate (`#1b2d3d`) strictly for Coach mentor surfaces.
- **Don't** put 3D bottom-lip bevels (`border-bottom: 3px–4px`) on static containers, read-only stat strips, or player bars—lips signal clickable press physics only.
- **Don't** place uppercase decorative eyebrows/kickers above workspace headlines or card titles.
- **Don't** use raw Unicode glyph characters (such as `✓`, `✕`, or emoji) as UI chrome icons where `lucide-react` vector icons belong (standard chess move annotations like `!!`, `?!`, `??` remain valid domain notation).
- **Don't** use Club Emerald (`#81b64c`) for error states, mentor callout fills, or secondary neutral controls; keep the four semantic accents distinct.
