<script lang="ts">
  import { untrack } from 'svelte';
  import CardFace from '../../shared/CardFace.svelte';
  import { cardName, isRed, SUITS } from '../../shared/cards';
  import GameScreen2 from '../../shared/GameScreen2.svelte';
  import { attachPan } from '../../shared/pan';
  import { formatSeed } from '../../shared/seed';
  import { createShake } from '../../shared/shake.svelte';
  import { saveJSON } from '../../shared/storage';
  import VariantPicker from '../../shared/VariantPicker.svelte';
  import { dealKlondike } from '../background';
  import { GAMES, KLONDIKE, parse, waitOf, type VariantProps } from '../variants';
  import {
    nextDeal,
    reducer,
    replayOf,
    STORAGE_KEY,
    type Action,
    type Deal,
    type Game,
  } from './game';
  import { bestTarget, type Card, type Draw, type Source } from './logic';

  let { initial, onswitch }: VariantProps<Game> = $props();
  // Customize's pick, "<variant>:<setting>", starting on this game each time it opens.
  let pickerOpens = $state(0);
  let pick = $state('');

  const isDraw = (s: string | undefined) => s === '1' || s === '3';
  let game = $state.raw(untrack(() => initial));
  // Cards glide between places only once the player has moved: not while the page lays out.
  let animate = $state(false);
  const dispatch = (action: Action) => {
    animate = true;
    game = reducer(game, action);
  };

  $effect(() => saveJSON(STORAGE_KEY, game));

  // ---- Layout, in pixels, from the space the board has ----

  let width = $state(360);
  let height = $state(560);
  // Card size: all seven columns across the space if they fit, but never smaller than five across
  // an upright phone (PHONE_W), so cards stay big enough to read and tap; and never so tall the
  // columns lose their room. On a phone the columns then come out wider than the screen and pan
  // sideways under a finger (scrollX), while the foundations, stock and waste stay put. A wider
  // screen (a tablet, a desktop) uses its extra width and only pans if it must.
  const PHONE_W = 400;
  const gap = $derived(Math.max(4, Math.min(width, PHONE_W) * 0.014));
  const across = (n: number, w = width) => (w - gap * (n - 1)) / n;
  const heightCap = $derived(height / (5.5 * 1.4));
  const cw = $derived(
    Math.max(
      Math.min(across(7), heightCap),
      Math.min(across(5, Math.min(width, PHONE_W)), heightCap),
    ),
  );
  const ch = $derived(cw * 1.4);
  const columnsW = $derived(7 * cw + 6 * gap);
  const maxScroll = $derived(Math.max(0, columnsW - width));
  // When the columns fit with room to spare, they're centered, and the stock and waste line up
  // with their right edge.
  const columnsLeft = $derived(Math.max(0, (width - columnsW) / 2));
  // null: not panned since the deal, so the columns sit centered.
  let scrollX = $state<null | number>(null);
  const sx = $derived(scrollX === null ? maxScroll / 2 : Math.min(Math.max(0, scrollX), maxScroll));
  const colX = (col: number) => columnsLeft + col * (cw + gap) - sx;
  // Laid out for a phone held upright: the four foundations centered along the top, the columns
  // fanning down below them, and the stock in the bottom-right corner with the waste just left of
  // it, where a thumb reaches. Long columns squeeze to stay clear of the bottom row.
  // On a tall screen the table is centered as a block: the top row, room for columns about as
  // long as a game usually gets (COLUMNS_H card heights), and the bottom row. It's a fixed size
  // rather than fitted to the cards, so it doesn't jump about as columns grow.
  const COLUMNS_H = 4;
  const blockH = $derived(ch * (2 + COLUMNS_H) + gap * 5);
  const topY = $derived(Math.max(0, (height - blockH) / 2));
  const bottomY = $derived(Math.max(0, height - topY - ch));
  const tableauY = $derived(topY + ch + gap * 2.5);
  const foundationX = (suit: number) => (width - (4 * cw + 3 * gap)) / 2 + suit * (cw + gap);
  const stockX = $derived(Math.min(width, columnsLeft + columnsW) - cw);
  const wasteX = $derived(stockX - cw - gap);

  interface Placed {
    card: Card;
    source: 'stock' | null | Source;
    up: boolean;
    x: number;
    y: number;
    z: number;
  }

  const placed = $derived.by(() => {
    const t = game.table;
    const out: Placed[] = [];
    // Stock: face down in the bottom-right corner.
    t.stock.forEach((card, k) =>
      out.push({ card, x: stockX, y: bottomY, z: k, up: false, source: 'stock' }),
    );
    // Waste: just left of the stock. The top one (or three) fans out leftward, so the card you
    // can play is always the one nearest the stock.
    const fan = game.draw === 3 ? 3 : 1;
    t.waste.forEach((card, k) => {
      const fromTop = t.waste.length - 1 - k;
      const shift = Math.min(fromTop, fan - 1, t.waste.length - 1) * cw * 0.42;
      out.push({
        card,
        x: wasteX - shift,
        y: bottomY,
        z: 100 + k,
        up: true,
        source: fromTop === 0 ? { from: 'waste' } : null,
      });
    });
    // Foundations: one slot per suit, centered along the top.
    t.foundations.forEach((n, suit) => {
      for (let r = 0; r < n; r++) {
        out.push({
          card: suit * 13 + r,
          x: foundationX(suit),
          y: topY,
          z: 200 + r,
          up: true,
          source: r === n - 1 ? { from: 'foundation', suit } : null,
        });
      }
    });
    // Tableau: face-down cards tightly stacked, face-up ones fanned; squeezed to end above the
    // stock and waste.
    const room = Math.max(0, bottomY - gap * 2.5 - tableauY - ch);
    t.tableau.forEach(({ down, up }, col) => {
      let downStep = ch * 0.13;
      let upStep = ch * 0.3;
      const need = down.length * downStep + Math.max(0, up.length - 1) * upStep;
      if (need > room && need > 0) {
        downStep *= room / need;
        upStep *= room / need;
      }
      down.forEach((card, k) =>
        out.push({
          card,
          x: colX(col),
          y: tableauY + k * downStep,
          z: 300 + k,
          up: false,
          source: null,
        }),
      );
      up.forEach((card, k) =>
        out.push({
          card,
          x: colX(col),
          y: tableauY + down.length * downStep + k * upStep,
          z: 330 + k,
          up: true,
          source: { from: 'tableau', col, index: k },
        }),
      );
    });
    return out.sort((a, b) => a.card - b.card);
  });

  // ---- Panning the columns sideways (only when they're wider than the screen) ----

  let table = $state<HTMLElement>();
  let panning = $state(false);
  $effect(() => {
    if (!table) return;
    return attachPan(table, {
      max: () => maxScroll,
      get: () => sx,
      set: (x) => (scrollX = x),
      onPanning: (on) => (panning = on),
    });
  });

  // ---- Taps ----

  const shake = createShake<Card>();

  function tap(p: Placed) {
    if (p.source === 'stock') return dispatch({ type: 'stock' });
    if (!p.source) return;
    if (!bestTarget(game.table, p.source)) return shake.start(p.card);
    dispatch({ type: 'tap', source: p.source });
  }

  function start(value: string): Promise<unknown> {
    const choice = value === 'start' ? parse(pick) : null;
    if (choice && choice.variant !== 'klondike') return onswitch(pick);
    if (choice && isDraw(choice.setting)) return deal(nextDeal(Number(choice.setting) as Draw));
    return Promise.resolve();
  }

  // Every deal is made in a worker (../background.ts), and opens with the columns centered.
  const deal = (next: Deal) =>
    dealKlondike(next).then((g) => {
      game = g;
      scrollX = null;
    });

  // What the menu's Details copies: what deals these cards again.
  const puzzle = $derived(`${formatSeed(game.seed)} · Klondike · draw ${game.draw}`);

  // Dev menu entries (../../shared/DevMenu.svelte): loaded by the dev server only, so a build leaves them out.
  let DevMenu = $state.raw<typeof import('../../shared/DevMenu.svelte').default>();
  if (import.meta.env.DEV)
    void import('../../shared/DevMenu.svelte').then((m) => (DevMenu = m.default));
  const win = () => {
    animate = true;
    game = {
      ...game,
      table: {
        stock: [],
        waste: [],
        foundations: [13, 13, 13, 13],
        tableau: game.table.tableau.map(() => ({ down: [], up: [] })),
      },
      done: true,
    };
  };

  function onKey(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]')) return;
    // Space or D draws from the stock (GameScreen2 handles Ctrl/Cmd+Z).
    if (e.key === ' ' || e.key === 'd') {
      e.preventDefault();
      dispatch({ type: 'stock' });
    }
  }
</script>

<svelte:document onkeydown={onKey} />

<GameScreen2
  canUndo={!game.done && game.history.length > 0}
  finished={game.done}
  onnext={() => deal(nextDeal(game.draw))}
  onopennew={() => {
    pick = `klondike:${game.draw}`;
    pickerOpens++;
  }}
  onstart={start}
  onundo={() => dispatch({ type: 'undo' })}
  {puzzle}
  subtitle="Klondike · {KLONDIKE[game.draw]}"
  title="Solitaire"
  wait={waitOf(pick)}
>
  {#snippet picker()}
    {#key pickerOpens}<VariantPicker games={GAMES} bind:value={pick} />{/key}
  {/snippet}
  {#snippet dev()}
    {#if DevMenu}<DevMenu replay={() => deal(replayOf(game))} {win} />{/if}
  {/snippet}
  <div class="board-area card-area">
    <div
      bind:this={table}
      style:--cw="{cw}px"
      style:--ch="{ch}px"
      class={['card-table sol-board', { animate, pannable: maxScroll > 0, panning }]}
      bind:clientWidth={width}
      bind:clientHeight={height}
    >
      <!-- Empty slots: the stock (tap to turn the waste over), foundations, and columns. -->
      <button
        style:transform="translate({stockX}px, {bottomY}px)"
        class="slot stock"
        aria-label={game.table.stock.length ? 'Draw' : 'Turn the waste over'}
        onclick={() => dispatch({ type: 'stock' })}
        type="button"
      >
        {#if !game.table.stock.length && game.table.waste.length}↻{/if}
      </button>
      {#each SUITS as suit, s (s)}
        <div
          style:transform="translate({foundationX(s)}px, {topY}px)"
          class="slot"
          aria-hidden="true"
        >
          {suit}
        </div>
      {/each}
      {#each { length: 7 } as _, col (col)}
        <div
          style:transform="translate({colX(col)}px, {tableauY}px)"
          class="slot"
          aria-hidden="true"
        ></div>
      {/each}

      {#each placed as p (p.card)}
        <button
          style:transform="translate({p.x}px, {p.y}px)"
          style:z-index={p.z}
          class={[
            'card',
            {
              down: !p.up,
              red: isRed(p.card),
              shake: shake.current === p.card,
              live: p.source !== null,
            },
          ]}
          aria-label={p.up ? cardName(p.card) : 'Face-down card'}
          onclick={() => tap(p)}
          type="button"
        >
          {#if p.up}<CardFace card={p.card} />{/if}
        </button>
      {/each}
    </div>
  </div>
</GameScreen2>
