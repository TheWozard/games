# AGENTS.md

Guidance for working in this repo. A collection of puzzle games shipped as one installable,
offline-capable PWA, built with Svelte 5 + TypeScript + Vite and served by GitHub Pages at
https://thewozard.github.io/games/. There is no backend: everything is static and runs on the device.

## Commands

```
npm install        # once
just dev           # Vite dev server, http://localhost:5173 (no service worker in dev)
just test          # Vitest unit tests (npm test)
just lint          # ESLint + Stylelint, and Prettier's check (npm run lint)
just fmt           # Prettier, then the linters' fixes (npm run format)
just build         # svelte-check (fails on warnings) + production build into dist/
just preview       # serve dist/ with its service worker, http://localhost:4173
just icons         # re-render the PNG app icons (needs Inkscape)
just blocks        # remake the Sliding Blocks puzzle list (about a quarter of an hour; --keep only trims it)
just mahjong-tiles # remake Mahjong's Riichi tile art from two public tile sets (needs a network connection)
just mahjong-layouts # remake Mahjong's archive layouts from the layout museum's GPL sources (needs a network connection)
```

Before calling a change done: `npm run lint`, `npm test` and `npm run build` must all pass with no
warnings.

## Layout

```
src/
  index.html            launcher: one card per game; its commit id (the build's) links to changes/
  changes/              the Changes page: the last 100 commit messages, written in at build time by
                        vite.config.ts (git log; the deploy checks out 100 commits for it)
  shared/               loaded by every page
    app.ts              shared CSS + service worker registration (import first in every main.ts)
    wakelock.ts         game pages keep the screen on until an hour without a touch (started by app.ts)
    base.css            color tokens, header bar, buttons, dialogs, page layout, shared rows
    storage.ts          loadJSON / saveJSON: localStorage that never throws
    settings.ts         how games look, set in the Display dialog from a game's menu (key games.settings.v1)
    Dialog.svelte       native modal <dialog>; buttons inside close it with their value
    GameScreen.svelte   every game's frame: header bar, <main class="play">, Next, New dialog, Ctrl+Z
    GameScreen2.svelte  its next version (Mahjong, Solitaire, Gradient, Orbs, Grid so far): fixed header with a menu (New, Customize, the game's
                        sections, the puzzle's seed/id), a stage holding only the board, controls floating over it
    ZoomStage.svelte, zoom.ts   GameScreen2's stage for a game that gives a `board` size: drawn at that
                        size (comfortable, never shrunk to start), it pans both ways and zooms (drag,
                        pinch, wheel; Ctrl/⌘+wheel zooms), from the whole board in view to twice the start,
                        and pans until an edge of the board is a quarter (side to side) or a third (up and down) of
                        the way across; centered above the bottom inset (`--safe-bottom`)
                        dev-only menu entries: a `dev` snippet, from a component loaded behind
                        `import.meta.env.DEV` so builds leave it out (see src/mahjong/DevMenu.svelte; src/shared/DevMenu.svelte
                        is just Win and Replay Deal, for any game that needs no more)
    NewDialog.svelte    the New Game dialog both frames open
    ui/                 standard pieces; use them rather than writing the markup again:
                        IconButton (round, header), MenuItem / MenuSection (GameScreen2's menu),
                        Button (.btn, `primary`, `small`), PickGroup + Choice (a New Game group of
                        tiles), Toggle (a check box tile, with an optional detail line and `aside`),
                        Slider (a number along a range, its value by the heading: Orbs' shots per row),
                        PickList (a long list of Toggles, any number on, drawn like a PickGroup,
                        with a row of filter Chips at its top: Mahjong's layouts)
                        Try them all at /dev/ui/ (`just dev`; src/dev/ui/), which logs every tap
    seed.ts             seeded random numbers, so a puzzle can be made again from its seed
    grid.ts             moves for digit-grid games (select, place, notes, undo, win)
    GridPlay.svelte     the whole screen for a digit-grid game; a game supplies a `layout`
    grid.css            board / cell / number-pad styles for GridPlay
    cards.ts, cards.css, CardFace.svelte   playing cards for Solitaire (Klondike, FreeCell, Spider)
    heap.ts             the priority queue of FreeCell's and Spider's best-first solvers
    BrushPicker.svelte, brush.css   what a tap places (Shading's games): a circle, the other picks behind it
  <game>/               one folder per game, picked up automatically as a build entry
    index.html          page shell: head + <body class="game"><div id="root">
    main.ts             imports ../shared/app, the game's CSS, mounts the component with mountGame
    logic.ts            pure rules: generator, solver, checks (no DOM, no Svelte)
    game.ts             state shape, isGame() validator, pure reducer
    <Game>.svelte       the screen
    <game>.css          game-specific styles
    *.test.ts           tests beside the code they test
public/                 copied to dist/ unchanged: icons/, manifest.webmanifest, .nojekyll
scripts/                one-off generators run on a laptop (blocks.ts: Sliding Blocks puzzles; mahjong-tiles.ts: Mahjong's Riichi tile art, credited in README.md and the game menu's Credits; mahjong-layouts.ts: Mahjong's archive layouts, src/mahjong/archive.ts)
eslint.config.js        lint rules, including some of the conventions below (pure logic.ts / game.ts, storage
                        through storage.ts, Lucide icons by path, no vibration)
stylelint.config.js     CSS lint (.css files and Svelte <style> blocks); Prettier (.prettierrc.json) formats
vite.config.ts          multi-page build (every src/*/index.html), PWA/Workbox config, Vitest config
.github/workflows/deploy.yml   lint, test + build, then publish dist/ to the gh-pages branch
```

Games: `sudoku` (Classic, Killer and Jigsaw, one page: `src/sudoku/classic/`, `src/sudoku/killer/`
and `src/sudoku/jigsaw/`, all on `GridPlay`, switched by `App.svelte`; `src/killer/` only forwards old links), `mines`, `bridges`, `gradient`, `untangle`,
`mahjong`, `loop`, `sort` (Color Sort), `flow`, `nonogram`, `shading` (Star Battle, Nurikabe, Hitori
and Light Up, one page: `src/shading/<game>/`, all on `ShadePlay`, switched by `App.svelte`),
`orbs` (an endless score attack: no win, a run ends in a loss; colors and shots per row are picked
separately, and the menu's Stats lists the last 20 runs that ended, `games.orbs.runs.v1`),
`solitaire` (Klondike, FreeCell and Spider, one page:
`src/solitaire/klondike/`, `src/solitaire/freecell/` and `src/solitaire/spider/`, switched by
`App.svelte`, all dealt by one worker, `src/solitaire/worker.ts`; `src/freecell/` only forwards old
links), `blocks` (Sliding Blocks).

Tools: `grid` (a blank 4×4 to 15×15 grid to work a puzzle out on: cells shaded, solid
edges between cells (dragged along the grid lines), and marks (up to 16 numbers, letters and symbols picked in Customize, `src/grid/marks.ts`) written or as notes, with undo; no rules, no win, so it passes `finished={false}` to `GameScreen2`. It gives no `board`
size, since ZoomStage's one-finger pan would take the drags that write across cells: the grid fits the
stage above the measured controls instead. A blank grid needs no making, so it has no worker and its
`onstart` / `onnext` settle at once). The launcher's wrench (top right) swaps its list from the games to the tools: the tools'
cards are marked `data-view="tools"` in `src/index.html`, and a tool page is otherwise built like a game.

## How a game is built

- **logic.ts is pure.** Generators take an optional `random` argument (default `Math.random`)
  so tests can drive them. Keep DOM and Svelte out of it.
- **game.ts holds all state changes** in a pure `reducer(game, action)`. It returns the _same
  object_ when an action changes nothing (tests rely on this). Game state is plain JSON.
- **Components** keep the game in `$state.raw`, replace it via the reducer, and save with
  `$effect(() => saveJSON(STORAGE_KEY, game))`. They render inside `<GameScreen>`, passing the
  title, current setting, undo, New options (or a `picker` snippet for several settings) and
  Next; the board and controls are its children, header extras a `status` snippet.
- **Saved games:** key `games.<name>.v1`. `isGame()` must reject anything that doesn't fit the
  current shape, so a stale save falls back to a new game instead of crashing. As a backstop,
  `mountGame` (`src/shared/mount.ts`) catches a save that passes the check but breaks the first
  render: it drops the saves the page loaded and reloads once into a new game, with a toast. No
  backward compatibility: when the saved shape changes, `isGame()` checks only the new one, and an
  older save just starts a new game (games are short). Don't keep code that reads or upgrades old shapes.
- **Digit-grid games** (Sudoku-like) don't need their own component: use `GridPlay` with a
  `layout(game)` that gives size, peers (cells that can't share a digit), thick walls, zone colors
  (0–4, drawn inset from each zone's outline; touching zones must differ) and cage labels. See
  `src/sudoku/killer/` and `src/sudoku/App.svelte` (two games on one page, via `variants`).

### Puzzle quality rules

- **Every puzzle must be solvable, and where the genre expects it, uniquely.** Sudoku, Killer,
  Bridges, Flow: unique solution, checked by a solver. Nonogram: the line solver finishes it. Shading's four: unique answer, checked by a solver. Mines: no guessing needed, checked by a
  deduction-only solver. Mahjong: dealt by playing backwards, so it can always be cleared.
  Untangle: built from a planar arrangement. Klondike, FreeCell, Spider: deals a solver can win.
  Orbs: endless, so nothing to prove solvable; tests cover where a shot sticks, what pops and
  falls, and that the same seed and shots play the same. Tests must prove this, not assume it.
- **Difficulty is what a puzzle asks of the player.** Classic Sudoku's is the techniques it needs,
  not how many givens it has: `src/sudoku/classic/grade.ts` solves like a person, and the
  generator keeps only puzzles that need the difficulty's own tier. Mahjong's is how forgiving a
  deal is: the share of games won by taking any free pair at random (`grader` in
  `src/mahjong/logic.ts`; Zen, its easiest, wins most, Focus, its hardest, almost none). A layout
  whose deals can't reach a difficulty isn't offered at it (`OUT_OF_REACH` in `src/mahjong/layouts.ts`;
  Clubs at Balance and Focus): `archive.test.ts` grades every layout at every difficulty it's offered at.
- **Too slow to generate on a phone? Ship a list.** Sliding Blocks' puzzles are made ahead of time
  by `scripts/blocks.ts` (`just blocks`, one thread per variant, about a quarter of an hour) into
  `src/blocks/puzzles.ts`, and played in order; it makes twice what it needs (`KEEP`: 10 Easy,
  30 Medium, 60 Hard) and keeps the most interesting (`interest` in `src/blocks/logic.ts`), and the
  tests re-check every stored puzzle. `just blocks --keep` re-scores the list and cuts it to
  `KEEP` without making new ones (about a minute).
  A list also works as a fallback: Klondike tries 8 random deals, then takes one of
  `src/solitaire/klondike/deals.ts` (winnable at both draws, suits renamed one of eight
  color-keeping ways), since a deal the solver can't win costs its whole budget.
- **Generation must stay fast on a phone.** Solvers take a step `budget`. When a check runs out,
  change the puzzle (split a cage, add a given, redraw) rather than looping forever. Benchmark
  with a throwaway test and aim for tens of milliseconds on a laptop.
- **A setting that can't be fast is marked slow** (Flow: Hard with Wrapping and no other rule,
  up to a few seconds; Loop: Hard, most of a second; Spider: Hard, a second or so on a phone). Its Play and Next turn orange, or red when it's likely over a second on a
  phone (`GameScreen`'s `wait` / `nextWait`: `'quick' | 'slow' | 'slower'`, `src/shared/wait.ts`;
  colors `--warn` and `--danger`), and the game makes it in a Web Worker (its own `worker.ts` and `background.ts`, on
  `inBackground` from `src/shared/background.ts`; see `src/loop/`):
  `onstart` / `onnext` return a promise, and the button shows a spinner until it settles, with the
  New Game dialog held open meanwhile.
- **On `GameScreen2`, every puzzle is made off the main thread,** quick setting or not: a game
  moving to it gets a `worker.ts` and `background.ts` (see `src/mahjong/`), and its `onstart` /
  `onnext` must return promises (GameScreen2's types require it). The first game on a first visit
  is made there too: an `App.svelte` shows the saved game, or deals one in the background and
  mounts the screen once it's ready (`src/mahjong/App.svelte`). Keep the inputs of a deal (seed
  and settings) as a plain JSON message, picked on the page, so the same deal comes out in the
  worker or in the fallback on the page.

## UI conventions

- **American English** everywhere: on-screen text, instructions, docs, comments and names
  (color, center, gray, neighbor, behavior, -ize).

- **Always dark.** Colors are tokens in `src/shared/base.css` (`--bg`, `--surface`, `--text`,
  `--muted`, `--accent`, `--danger`...). Use them, not raw colors. The manifest's
  `background_color` / `theme_color` and each page's `<meta name="theme-color">` must equal `--bg`
  (#16181d) so Android's system bars blend in.
- **Page shell** (drawn by `GameScreen`): `<body class="game">`, a `<header class="bar">` (back to
  the launcher, `<h1>` with the setting in `<small>`, optional status, Undo if the game has undo,
  then the "+" that opens the New dialog, last on the right), then `<main class="play">`, which
  centers the board vertically.
- **Controls under the board, always in this order:**
  1. `.tools` row of the game's other actions: Clear/Erase, Notes, Shuffle. Undo and New
     are in the header; leave the row out if nothing's left.
  2. A row for _what a tap places_, if the game needs one (the number pad). Prefer gestures to mode
     buttons: Mines flags on long-press, Bridges builds by dragging and removes by swiping.
  3. A `.status` note only for a state the player must act on (Mahjong stuck → Shuffle). Wins and
     losses (Mines' mine) just bring up Next; dead ends aren't called (Color Sort: Undo out of it), and
     nothing nudges a player toward the finish (Flow says nothing when every pair is joined but
     squares are empty). No how-to text on the game screen: instructions live behind the card's
     **i** button in `src/index.html`.
- **Color as the piece** (Color Sort, Flow): use `PALETTE` from `src/shared/palette.ts`, twelve
  colors chosen to stay distinct on the dark background; take them from the start of the list.
- **Toggles** use `aria-pressed`. `base.css` styles `[aria-pressed="true"]` as selected.
- **Toasts:** `toast('message')` from `src/shared/toast.ts` shows a short note at the bottom of
  the screen (about 2.5s, tap to dismiss, announced to screen readers, above dialogs); pass
  `{ tone: 'error' }` for the red version (a loss, a refused move). Use it for brief, passing
  feedback, not for anything the player has to act on or read again.
- **Never scroll:** game pages are exactly one screen tall (`body.game`). Put the board inside
  `<div class="board-area">`, which fills the space left between header and controls, and size
  it with container units: `width: min(100cqw, 100cqh * cols / rows); aspect-ratio: cols / rows`. For grids, set both `grid-template-columns` and
  `grid-template-rows` to `repeat(n, 1fr)`; without rows, rows with less content collapse.
  One exception: on thin screens Solitaire's columns and Nonogram's bigger grids (row
  clues pan off too; a pan starts off the cells, since a drag on them paints) are wider than the
  screen so cards and cells stay large, and pan sideways under a finger (`src/shared/pan.ts`; not
  page scrolling: the page itself never moves). Nonogram uses `GameScreen`'s `wide`, so a tablet or
  desktop shows everything and only pans if it must; Solitaire, on `GameScreen2` with no `board`
  size (FreeCell's and Spider's card drags would fight ZoomStage's pan), fills the stage the same way.
  On `GameScreen2`, a game otherwise passes its board's comfortable size as `board`, and the stage pans
  it both ways and zooms it (`ZoomStage.svelte`; Mahjong), so odd shapes keep their size on a phone.
- **Touch:** set `user-select: none`, `-webkit-touch-callout: none` and
  `touch-action: manipulation` (or `none` while dragging) on boards. Long-press, drags and taps
  must not fire each other. No vibration: feedback is visual only.
- **New Game dialog** (`GameScreen`; one shape in every game):
  - Title "New Game" (GameScreen2 calls it "Customize", as its menu entry is), an × in the top corner to close it (Escape and the backdrop too), and one
    **Play** button at the bottom. Nothing else in the dialog starts a game: choices only select.
  - Every group of choices has a `.pick-title` heading ("Difficulty" for Easy / Medium / Hard,
    "Size" for real sizes, "Rules" for optional rules, "Layout"...), over a `.pick` row of
    `aria-pressed` tiles (`PickGroup` + `Choice`), drawn as one darker segmented strip with the
    picked tile lit up in it by a highlight that slides between them (`slidePick` in
    `src/shared/ui/slide.ts`, which PickGroup attaches; put it on any hand-made `.pick` row): a name in `<strong>` and an optional short detail in `<span>`, which
    should fit on one line ("9×9 · 5 colors", "10 mines").
  - One group: pass `options` (`{ value, label, detail? }`), `current` and `optionsTitle`. Several:
    a `picker` snippet of such groups (`RulesPicker` for a size plus optional rules: one line per
    rule, a check box toggle and an **i** that opens a short explanation, one line if it can be);
    Play then calls `onstart('start')`. Solitaire puts tabs (`.pick-tabs`) above its groups to pick
    the game.
  - A group where any number can be on (Mahjong's Layouts, a pool each deal draws from) shows a
    check box on each tile (`.btn.toggle`, like the rules) and small **All** / **None** buttons
    beside its heading; pass `canPlay={false}` while nothing is picked, which disables Play.
  - The header's subtitle lists the picks in the same order, joined by " · ".
- **Capitalization:** Title Case for names the player sees as labels: game titles, dialog titles,
  headings, tabs, choice names and buttons ("New Game", "Fixed Tiles", "Twin Peaks", "Play").
  Lowercase for detail lines and units ("10 mines", "straight lines"); a subtitle keeps each part's
  own case ("10 dots · Lines · Circle"). Sentence case for full sentences (how-to text, toasts).
- **Settings** (Display in a game's menu, which opens the Display dialog: GameScreen2's
  `settings`) are for how a game looks, never how it plays (that's the New Game dialog). The dialog
  looks like New Game (a `PickGroup` of `Choice` tiles per setting) but has no Play: a tap saves
  with `saveSetting()` and changes the game at once. Add a setting to `CHOICES` in
  `src/shared/settings.ts` (first choice is the default), keep it in `$state` from
  `loadSettings()`, and add its group to the game's `settings` snippet. Mahjong has three: Tile Art
  (Classic / Riichi), Tile Faces (Full / Inset) and Blocked Tiles (Dimmed / Plain). Grid, a tool with
  no rules to change, keeps three per group of marks (numbers, letters, symbols) there: the notes
  writing a mark clears (Keep / Lines / Grid), Notes (off: Notes writes that group's marks
  instead), Highlight and Faded. Orbs has two: Launch (On Release, a touch launches when it
  lifts / Button, a touch only aims and a Launch button under the board fires) and Aim Line (Full, to
  where a shot first touches / Short, just its start / Orb, Full plus a gray orb where it would settle).
- **Calm by default:** no timers, and no messages when a game ends: the finished board stays on
  screen and a floating **Next** button (`GameScreen`'s `finished` / `onnext`) appears, starting
  another puzzle with the same settings; **+** (New) is for changing them. Zen games (Gradient, Untangle, Mahjong) also have no fail state.
- **No hints, in any game.** The player works every puzzle out alone; don't add a hint button or
  anything that reveals a move, even where a solver could supply one.
- **Undo everywhere except Mines and Orbs.** Mines is about the risk of a wrong tap, so a mistake
  stands; Orbs is a score attack, so every shot counts.
- **Relative URLs only.** The site lives under `/games/`. Link between pages with `../`. Reference
  files in `public/` root-relative (`/icons/icon.svg`); the build rewrites them.

### Gotchas

- **SVG `<use>`:** CSS from the page doesn't reliably reach the copies that `<use>` draws. Put
  `text-anchor`, `font-family` and similar on the symbol's elements as attributes.
- **Grid lines:** every grid board uses the same line sizes, in screen pixels whatever the board's
  size: `--grid-thin`, `--grid-thick` and `--grid-radius` in `base.css`. In HTML (Sudoku), draw
  thin lines as `gap` over a line-colored background, thick lines as overlays (`::after`) centered
  on the gap, and the border as the board's own; borders on one side make cells look uneven. In SVG
  (Shading), draw lines with `vector-effect: non-scaling-stroke` so a stroke width in pixels stays
  that wide, and use the border of the `<svg>` itself where nothing else shares it (Nonogram draws
  its frame, since the clues share its svg).
- **Service worker caching:** a browser that has visited the built site serves the _previous_
  build until the new worker activates. Use a fresh browser profile when screenshotting, and
  expect one reload on devices after a deploy.

## Adding a game

1. Create `src/<name>/` with `index.html` (copy one from another game; keep the manifest, icon
   and theme-color tags), `main.ts`, `logic.ts`, `game.ts`, the component and CSS.
2. Write tests: generator validity and solvability, reducer moves, undo, win, and an `isGame`
   JSON round trip.
3. Add a card to `src/index.html` (see Icons below) with its **i** button and `.how` popover of
   instructions, and a line to the game list in `README.md`.
4. `npm test && npm run build`, then check it at phone size (390×844 and 360 wide).

Nothing else to register: Vite finds the page, and Workbox precaches every built file.

## Icons

- **App icon:** `public/icons/icon.svg` is the source. `just icons` renders `icon-512.png`,
  `icon-192.png` and `apple-touch-icon.png` from it with Inkscape. Commit the PNGs. Keep the
  artwork inside the central 80% so it survives Android's maskable crop. The manifest lists the
  512 PNG as both `any` and `maskable`.
- **Icons inside a game** (buttons, tools) come from Lucide (`@lucide/svelte`, ISC). Import each
  icon by its own path, `import Eraser from '@lucide/svelte/icons/eraser'`, so only the icons used
  are built in, and mark them `aria-hidden`. A button that shows only an icon gets its name as
  `aria-label` (and `title`). See Sudoku's Erase / Notes / Set (`src/shared/GridPlay.svelte`).
- **Game card icons** are hand-written inline SVGs in `src/index.html`, `viewBox="0 0 48 48"`, drawn
  with `currentColor` (the accent) and `var(--surface)` for knock-outs. Keep them simple: an outer
  rounded square or a few shapes, legible at 48px. Gradient's card is the one exception that uses
  its own colors.

## Formatting and lint

- Prettier formats every file (`just fmt`); don't hand-format against it. It also sorts imports
  (built-ins, packages, then relative paths; side-effect imports such as `../shared/app` stay
  where they are) and the keys of `package.json`. Stylelint puts CSS properties in one order
  (`stylelint-config-recess-order`: position, layout, size, box, typography, then visual); a
  comment inside a rule moves with the declaration under it, so a comment about the whole rule goes
  above its selector. Generated data
  (`src/blocks/puzzles.ts`, `src/mahjong/archive.ts`, `src/solitaire/klondike/deals.ts`,
  `faces.svg`) is left as its scripts write it (`.prettierignore`).
- Sorted wherever order means nothing at run time: the keys of JSON files (Prettier; arrays keep
  their order), and with ESLint's fixes, interface and object-type members, union and intersection
  members, exports, and Svelte attributes (`svelte/sort-attributes`, which never moves one past a
  `{...spread}`). Not object literals: `CHOICES`, `DIFFICULTIES` and the like are read in order.
- ESLint's `no-unsafe-*` rules are off: typescript-eslint can't read the types of `.svelte`
  imports. Mark a promise left to run on its own with `void` (`no-floating-promises`).
- Silence a rule only for one line, with a reason: `// eslint-disable-next-line <rule> -- why`.
- Every `<button>` says its `type` (`svelte/button-has-type`). Inside a `Dialog` (a
  `<form method="dialog">`) or GameScreen2's menu, a button that closes it with its value is
  `type="submit"`; any other is `type="button"`.
- `a.at(-1)` rather than `a[a.length - 1]` (`unicorn/prefer-at`); it's typed as possibly
  `undefined`, so add `!` where the array can't be empty.

## Testing

- Unit tests run in Node (Vitest). Put them beside the module as `*.test.ts`.
- Random tests should loop several runs. When a test needs a rare situation (a crossing, an
  ambiguous layout), retry until it occurs and use `expect.hasAssertions()`, so it can never
  pass without checking anything.
- **Component checks** aren't part of the suite. When a UI change needs one, do a throwaway run:
  `npm i --no-save jsdom`, a temporary config merging `vite.config.ts` with
  `resolve: { conditions: ['browser'] }`, mount the component, `flushSync()` after each event,
  then delete the files and `npm prune`. jsdom lacks `showModal`, `animate` and
  `getScreenCTM`, so stub them.
- jsdom can't test real dragging, layout or fonts. Check visually in a browser at phone size.

## Toolchain notes

- TypeScript is pinned to 6.x: `svelte-check` doesn't support TypeScript 7 yet.
- `vite.config.ts` uses `base: './'`. The service worker is registered from `src/shared/app.ts`
  with a URL worked out from the script's own location, because the plugin's helper resolves it
  relative to the page and breaks in sub-folders.
- `npm audit` reports moderate issues in Workbox's build-time dependencies. They don't ship to
  users.

## Deploying

Pushing to `main` runs the workflow: `npm ci`, tests, build, then publishes `dist/` to `gh-pages`
(force-orphaned, one commit). Pages serves that branch. Building runs with read-only access; only
the separate `publish` job, which pull requests skip, can write. Don't edit `gh-pages` by hand. Commit
messages follow Conventional Commits (`feat:`, `fix:`, `refactor:`...).
