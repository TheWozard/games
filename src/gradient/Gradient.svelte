<!--
  Gradient's screen, on GameScreen2 without a `board` size: ZoomStage would take a one-finger drag
  to pan, and here a drag moves a tile. So the board fits the stage, as on GameScreen.

  Two ways to swap: tap one tile, then another; or drag a tile, which follows the finger, onto
  another (the one under the finger is ringed), and let go. Dropped anywhere else, it glides back.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import GameScreen2 from '../shared/GameScreen2.svelte';
  import { formatSeed } from '../shared/seed';
  import { saveJSON } from '../shared/storage';
  import Choice from '../shared/ui/Choice.svelte';
  import PickGroup from '../shared/ui/PickGroup.svelte';
  import { slidePick } from '../shared/ui/slide';
  import { dealInBackground } from './background';
  import {
    describe,
    lines,
    nextDeal,
    reducer,
    replayOf,
    STORAGE_KEY,
    type Action,
    type Deal,
    type Game,
    type Settings,
  } from './game';
  import { fixedTiles, palette, PATTERNS, SIZES, toCss, type Pattern, type Size } from './logic';

  // The game to start on: the saved one, or one App.svelte made.
  let { initial }: { initial: Game } = $props();
  let game = $state.raw(untrack(() => initial));
  const dispatch = (action: Action) => (game = reducer(game, action));

  const colors = $derived(palette(game.cols, game.rows, game.corners).map(toCss));
  const label = $derived(describe(game));
  const marks = $derived(lines(game));

  // What Customize has picked so far; it opens on the current game's settings.
  let choice = $state<Settings>({ size: 'small', pattern: 'checker' });

  $effect(() => saveJSON(STORAGE_KEY, game));

  // Every puzzle is made in a worker (background.ts).
  const deal = (next: Deal) => dealInBackground(next).then((g) => (game = g));

  // What the menu's Details copies: what makes these tiles again.
  const puzzle = $derived(`${formatSeed(game.seed)} · ${label}`);

  // Dev menu entries (../shared/DevMenu.svelte): loaded by the dev server only, so a build leaves them out.
  let DevMenu = $state.raw<typeof import('../shared/DevMenu.svelte').default>();
  if (import.meta.env.DEV)
    void import('../shared/DevMenu.svelte').then((m) => (DevMenu = m.default));
  const win = () =>
    (game = { ...game, order: game.order.map((_, pos) => pos), selected: null, done: true });

  // Tiny previews of each pattern in the dialog (Scattered uses a fixed example).
  const PREVIEW = { cols: 4, rows: 5 };
  let seed = 7;
  const example = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const previews = Object.fromEntries(
    (Object.keys(PATTERNS) as Pattern[]).map((p) => [
      p,
      fixedTiles(PREVIEW.cols, PREVIEW.rows, p, example),
    ]),
  ) as Record<Pattern, boolean[]>;

  // ---- Taps and drags ----
  // A press on a loose tile that moves a little becomes a drag: the tile follows the finger, and
  // letting go over another loose tile swaps the two (the swap animates from where it was
  // dropped). A press that doesn't move is an ordinary tap, and the click after a drag is ignored.

  let board = $state<HTMLDivElement>();
  let press: null | { id: number; pos: number; x: number; y: number } = null;
  let drag = $state<null | { dx: number; dy: number; from: number; over: null | number }>(null);
  let swallowClick = false;
  // The tile just dropped onto another, while the swap animates (by its id). Its transform mustn't
  // ease back from where the finger left it as well: that transition and the swap's own animation,
  // which starts from the same spot, would add up and knock it sideways.
  let landing = $state<null | number>(null);
  let landed = 0;

  /** The loose tile under a point, other than `from`; null if none. */
  function tileAt(x: number, y: number, from: number): null | number {
    const r = board?.getBoundingClientRect();
    if (!r) return null;
    const c = Math.floor(((x - r.left) / r.width) * game.cols);
    const row = Math.floor(((y - r.top) / r.height) * game.rows);
    if (c < 0 || c >= game.cols || row < 0 || row >= game.rows) return null;
    const pos = row * game.cols + c;
    return pos === from || game.fixed[pos] ? null : pos;
  }

  function pointerDown(e: PointerEvent, pos: number) {
    swallowClick = false;
    if (game.done || game.fixed[pos] || press) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    press = { id: e.pointerId, pos, x: e.clientX, y: e.clientY };
  }

  function pointerMove(e: PointerEvent) {
    if (e.pointerId !== press?.id) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (!drag && Math.hypot(dx, dy) < 6) return;
    if (!drag) board?.setPointerCapture?.(e.pointerId);
    drag = { from: press.pos, dx, dy, over: tileAt(e.clientX, e.clientY, press.pos) };
  }

  function pointerUp(e: PointerEvent) {
    if (e.pointerId !== press?.id) return;
    if (drag) {
      swallowClick = true;
      if (drag.over !== null) {
        landing = game.order[drag.from];
        clearTimeout(landed);
        landed = window.setTimeout(() => (landing = null), 300);
        dispatch({ type: 'swap', from: drag.from, to: drag.over });
      }
    }
    press = null;
    drag = null;
  }

  function cancel() {
    press = null;
    drag = null;
  }

  function click(pos: number) {
    if (swallowClick) {
      swallowClick = false;
      return;
    }
    dispatch({ type: 'tap', pos });
  }

  /** Which corner of the board a position is, so a finished board keeps its rounded corners. */
  const corner = (pos: number) => ({
    'corner-tl': pos === 0,
    'corner-tr': pos === game.cols - 1,
    'corner-bl': pos === game.cols * (game.rows - 1),
    'corner-br': pos === game.cols * game.rows - 1,
  });
</script>

<GameScreen2
  canUndo={!game.done && game.history.length > 0}
  finished={game.done}
  onnext={() => deal(nextDeal(game))}
  onopennew={() => (choice = { size: game.size, pattern: game.pattern })}
  onstart={(value) => (value === 'start' ? deal(nextDeal(choice)) : Promise.resolve())}
  onundo={() => dispatch({ type: 'undo' })}
  {puzzle}
  subtitle={label}
  title="Gradient"
>
  {#snippet picker()}
    <PickGroup class="sizes" title="Size">
      {#each Object.entries(SIZES) as [key, s] (key)}
        <Choice
          detail="{s.cols}×{s.rows}"
          label={s.label}
          onclick={() => (choice.size = key as Size)}
          pressed={choice.size === key}
        />
      {/each}
    </PickGroup>

    <!-- A preview over each name, which is small: its own tiles, not Choice's. -->
    <h3 class="pick-title">Fixed Tiles</h3>
    <div class="pick patterns" {@attach slidePick}>
      {#each Object.entries(PATTERNS) as [key, p] (key)}
        <button
          class="btn"
          aria-pressed={choice.pattern === key}
          onclick={() => (choice.pattern = key as Pattern)}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 {PREVIEW.cols * 5} {PREVIEW.rows * 5}">
            {#each previews[key as Pattern] as fixed, i (i)}
              <rect
                class={fixed ? 'fixed' : 'loose'}
                height="4"
                rx="1"
                width="4"
                x={(i % PREVIEW.cols) * 5 + 0.5}
                y={Math.floor(i / PREVIEW.cols) * 5 + 0.5}
              />
            {/each}
          </svg>
          <span>{p.label}</span>
        </button>
      {/each}
    </div>
  {/snippet}
  {#snippet dev()}
    {#if DevMenu}<DevMenu replay={() => deal(replayOf(game))} {win} />{/if}
  {/snippet}

  <!-- The board, with a marker beside each row and under each column that lights up when that
       line is all in place. Lines made only of fixed tiles are always right, so they get none. -->
  <div class="board-area gradient-area">
    <div
      style:--cols={game.cols}
      style:--rows={game.rows}
      class={['gradient-wrap', { done: game.done }]}
    >
      <div
        bind:this={board}
        class="gradient-board"
        aria-label="Gradient tiles"
        onlostpointercapture={(e) => {
          // A touch is captured to the tile it lands on, and taking it for the board as a drag
          // starts makes that tile lose it: only the board's own loss ends the drag.
          if (e.target === board) cancel();
        }}
        onpointercancel={cancel}
        onpointermove={pointerMove}
        onpointerup={pointerUp}
        role="group"
      >
        {#each game.order as id, pos (id)}
          {@const lifted = drag?.from === pos}
          <button
            style:background={colors[id]}
            style:transform={lifted ? `translate(${drag!.dx}px, ${drag!.dy}px) scale(1.08)` : null}
            class={[
              'tile',
              corner(pos),
              {
                fixed: game.fixed[pos],
                selected: game.selected === pos && !lifted,
                dragging: lifted,
                landing: landing === id,
                target: drag?.over === pos,
              },
            ]}
            aria-label={game.fixed[pos] ? 'Fixed tile' : 'Tile'}
            aria-pressed={game.selected === pos}
            data-pos={pos}
            onclick={() => click(pos)}
            onpointerdown={(e) => pointerDown(e, pos)}
            type="button"
            animate:flip={{ duration: 260 }}
          ></button>
        {/each}
      </div>
      <div class="marks rows" aria-hidden="true">
        {#each marks.rows as line, r (r)}<span
            class={['mark', { on: line.correct, none: line.fixed }]}
          ></span>{/each}
      </div>
      <div class="marks cols" aria-hidden="true">
        {#each marks.cols as line, c (c)}<span
            class={['mark', { on: line.correct, none: line.fixed }]}
          ></span>{/each}
      </div>
    </div>
  </div>
</GameScreen2>
