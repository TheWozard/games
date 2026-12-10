<script lang="ts">
  import { untrack } from 'svelte';
  import CardFace from '../../shared/CardFace.svelte';
  import { cardName, isRed } from '../../shared/cards';
  import GameScreen2 from '../../shared/GameScreen2.svelte';
  import { attachPan } from '../../shared/pan';
  import { formatSeed } from '../../shared/seed';
  import { createShake } from '../../shared/shake.svelte';
  import { saveJSON } from '../../shared/storage';
  import { toast } from '../../shared/toast';
  import VariantPicker from '../../shared/VariantPicker.svelte';
  import { dealSpider } from '../background';
  import { GAMES, parse, waitOf, type VariantProps } from '../variants';
  import {
    nextDeal,
    reducer,
    replayOf,
    STORAGE_KEY,
    type Action,
    type Deal,
    type Game,
  } from './game';
  import {
    bestTarget,
    canDeal,
    canMove,
    COLUMNS,
    DIFFICULTIES,
    faceOf,
    isDifficulty,
    lifted,
    runStart,
    type Card,
    type Source,
  } from './logic';

  let { initial, onswitch }: VariantProps<Game> = $props();
  // Customize's pick, "<variant>:<setting>", starting on this game each time it opens.
  let pickerOpens = $state(0);
  let pick = $state('');

  let game = $state.raw(untrack(() => initial));
  // Cards glide between places only once the player has moved: not while the page lays out.
  let animate = $state(false);
  const dispatch = (action: Action) => {
    animate = true;
    game = reducer(game, action);
  };

  $effect(() => saveJSON(STORAGE_KEY, game));

  function start(value: string): Promise<unknown> {
    const choice = value === 'start' ? parse(pick) : null;
    if (choice && choice.variant !== 'spider') return onswitch(pick);
    if (choice && isDifficulty(choice.setting)) return deal(nextDeal(choice.setting));
    return Promise.resolve();
  }

  // Every deal is made in a worker (../background.ts), and opens with the columns centered.
  const deal = (next: Deal) =>
    dealSpider(next).then((g) => {
      game = g;
      scrollX = null;
    });

  // What the menu's Details copies: what deals these cards again.
  const puzzle = $derived(
    `${formatSeed(game.seed)} · Spider · ${DIFFICULTIES[game.difficulty].label}`,
  );

  // Dev menu entries (../../shared/DevMenu.svelte): loaded by the dev server only, so a build leaves them out.
  let DevMenu = $state.raw<typeof import('../../shared/DevMenu.svelte').default>();
  if (import.meta.env.DEV)
    void import('../../shared/DevMenu.svelte').then((m) => (DevMenu = m.default));
  const win = () => {
    animate = true;
    const t = game.table;
    const all = [...t.stock, ...t.out.flat(), ...t.columns.flatMap((c) => [...c.down, ...c.up])];
    // Eight runs of one suit each, King first: a run is the 13 cards of one copy.
    const out = Array.from({ length: 8 }, (_, copy) =>
      all.filter((c) => Math.floor(c / 13) === copy).sort((a, b) => b - a),
    );
    game = {
      ...game,
      table: { ...t, stock: [], out, columns: t.columns.map(() => ({ down: [], up: [] })) },
      done: true,
    };
  };

  // ---- Layout, in pixels, from the space the board has ----
  // Laid out for a phone held upright: the ten columns from the top, and along the bottom, where a
  // thumb reaches, the runs gone out at the left and the stock at the right, a card showing for
  // each deal left in it. Card size: all ten columns across the space if they fit, but never
  // smaller than six across an upright phone (PHONE_W), so cards stay big enough to read and drag;
  // and never so tall the columns lose their room. On a phone the columns then come out wider than
  // the screen and pan sideways (scrollX), while the bottom row stays put. A wider screen uses its
  // extra width and only pans if it must.

  let width = $state(360);
  let height = $state(560);
  const PHONE_W = 400;
  const gap = $derived(Math.max(3, Math.min(width, PHONE_W) * 0.012));
  const across = (n: number, w = width) => (w - gap * (n - 1)) / n;
  const heightCap = $derived(height / (5.5 * 1.4));
  const cw = $derived(
    Math.max(
      Math.min(across(COLUMNS), heightCap),
      Math.min(across(6, Math.min(width, PHONE_W)), heightCap),
    ),
  );
  const ch = $derived(cw * 1.4);
  const columnsW = $derived(COLUMNS * cw + (COLUMNS - 1) * gap);
  const maxScroll = $derived(Math.max(0, columnsW - width));
  // When the columns fit with room to spare, they're centered, and the bottom row lines up with
  // their edges.
  const columnsLeft = $derived(Math.max(0, (width - columnsW) / 2));
  // null: not panned since the deal, so the columns sit centered.
  let scrollX = $state<null | number>(null);
  const sx = $derived(scrollX === null ? maxScroll / 2 : Math.min(Math.max(0, scrollX), maxScroll));
  const colX = (col: number) => columnsLeft + col * (cw + gap) - sx;
  const tableauY = 0;
  const bottomY = $derived(Math.max(0, height - ch));
  const step = $derived(cw * 0.2); // between the piles of the bottom row
  const stockX = $derived(Math.min(width, columnsLeft + columnsW) - cw);
  const outX = $derived(columnsLeft);

  interface Placed {
    buried?: boolean; // face up, but under cards that aren't a run off it: can't be picked up yet
    card: Card;
    source: 'stock' | null | Source; // where a tap or drag picks it up from (null: not movable)
    up: boolean;
    x: number;
    y: number;
    z: number;
  }

  const placed = $derived.by(() => {
    const t = game.table;
    const out: Placed[] = [];
    // The stock: a pile per deal left, the next to be dealt at the right, on top.
    t.stock.forEach((card, k) => {
      const pile = Math.floor(k / COLUMNS);
      out.push({
        card,
        x: stockX - (4 - pile) * step,
        y: bottomY,
        z: 1 + k,
        up: false,
        source: 'stock',
      });
    });
    // Runs gone out: a pile each, its King on top.
    t.out.forEach((run, i) =>
      run.forEach((card, k) =>
        out.push({
          card,
          x: outX + i * step,
          y: bottomY,
          z: 200 + i * 13 + (12 - k),
          up: true,
          source: null,
        }),
      ),
    );
    // Columns end above the bottom row, squeezed to fit if they must.
    const room = Math.max(0, bottomY - gap * 2.5 - tableauY - ch);
    t.columns.forEach(({ down, up }, col) => {
      let downStep = ch * 0.1;
      let upStep = ch * 0.28;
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
          z: 400 + k,
          up: false,
          source: null,
        }),
      );
      const start = runStart(t, col);
      up.forEach((card, k) =>
        out.push({
          card,
          x: colX(col),
          y: tableauY + down.length * downStep + k * upStep,
          z: 450 + k,
          up: true,
          source: k >= start ? { col, index: k } : null,
          buried: k < start,
        }),
      );
    });
    return out.sort((a, b) => a.card - b.card); // stable order, so cards animate between places
  });

  // ---- Taps and drags ----
  // A tap sends cards to their best place; dragging puts them exactly where they're dropped.
  // A press must move a little before it counts as a drag, and the click after a drag is ignored.

  let board = $state<HTMLDivElement>();
  const shake = createShake<Card>();
  let press: null | { card: Card; id: number; source: Source; x: number; y: number } = null;
  // sx0: the pan when the drag began. Lifted cards stay under the finger as the columns pan.
  let drag = $state<null | { cards: Card[]; dx: number; dy: number; sx0: number }>(null);
  let pointerX = 0; // where the finger is, across the board, while dragging
  const dragShift = $derived(drag ? sx - drag.sx0 : 0);
  let swallowClick = false;

  function dealStock() {
    if (game.done || !game.table.stock.length) return;
    if (!canDeal(game.table)) {
      toast('Fill every column before dealing', { tone: 'error' });
      return;
    }
    dispatch({ type: 'deal' });
  }

  function tap(p: Placed) {
    if (swallowClick) {
      swallowClick = false;
      return;
    }
    if (p.source === 'stock') return dealStock();
    if (!p.source || game.done) return;
    if (bestTarget(game.table, p.source) === null) return shake.start(p.card);
    dispatch({ type: 'tap', source: p.source });
  }

  function pointerDown(e: PointerEvent, p: Placed) {
    swallowClick = false;
    if (!p.source || p.source === 'stock' || game.done || press) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    press = { id: e.pointerId, source: p.source, card: p.card, x: e.clientX, y: e.clientY };
  }

  function pointerMove(e: PointerEvent) {
    if (e.pointerId !== press?.id) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    pointerX = e.clientX - (board?.getBoundingClientRect().left ?? 0);
    if (!drag) {
      if (Math.hypot(dx, dy) < 8) return;
      board?.setPointerCapture?.(e.pointerId);
      drag = { cards: lifted(game.table, press.source) ?? [], dx, dy, sx0: sx };
    } else {
      drag = { ...drag, dx, dy };
    }
  }

  /** The column the dragged cards' top card is over, if any (not the bottom row). */
  function dropTarget(): null | number {
    if (!press || !drag) return null;
    const p = placed.find((q) => q.card === press!.card);
    if (!p) return null;
    const cx = p.x + dragShift + drag.dx + cw / 2;
    const cy = p.y + drag.dy + ch / 2;
    if (cy > bottomY - gap) return null;
    return Math.min(
      COLUMNS - 1,
      Math.max(0, Math.floor((cx - columnsLeft + sx + gap / 2) / (cw + gap))),
    );
  }

  function pointerUp(e: PointerEvent) {
    if (e.pointerId !== press?.id) return;
    if (drag) {
      swallowClick = true;
      const to = dropTarget();
      if (to !== null && canMove(game.table, press.source, to))
        dispatch({ type: 'move', source: press.source, to });
      else if (to !== null && to !== press.source.col) shake.start(press.card);
    }
    press = null;
    drag = null;
  }

  function pointerCancel() {
    press = null;
    drag = null;
  }

  // While a card is dragged near either edge, the columns pan to bring the hidden ones in.
  $effect(() => {
    if (!drag) return;
    let frame = requestAnimationFrame(function stepPan() {
      const edge = Math.min(40, width * 0.1);
      if (pointerX < edge) scrollX = Math.max(0, sx - 8);
      else if (pointerX > width - edge) scrollX = Math.min(maxScroll, sx + 8);
      frame = requestAnimationFrame(stepPan);
    });
    return () => cancelAnimationFrame(frame);
  });

  // Panning the columns: a press anywhere but on a card that can be dragged.
  let panning = $state(false);
  $effect(() => {
    if (!board) return;
    return attachPan(board, {
      max: () => maxScroll,
      get: () => sx,
      set: (x) => (scrollX = x),
      onPanning: (on) => (panning = on),
      startsPan: (e) => !(e.target instanceof Element && e.target.closest('.card.live')),
    });
  });

  function onKey(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]')) return;
    // Space or D deals from the stock (GameScreen2 handles Ctrl/Cmd+Z).
    if (e.key === ' ' || e.key === 'd') {
      e.preventDefault();
      dealStock();
    }
  }
</script>

<svelte:document onkeydown={onKey} />

<GameScreen2
  canUndo={!game.done && game.history.length > 0}
  finished={game.done}
  nextWait={waitOf(`spider:${game.difficulty}`)}
  onnext={() => deal(nextDeal(game.difficulty))}
  onopennew={() => {
    pick = `spider:${game.difficulty}`;
    pickerOpens++;
  }}
  onstart={start}
  onundo={() => dispatch({ type: 'undo' })}
  {puzzle}
  subtitle="Spider · {DIFFICULTIES[game.difficulty].label}"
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
      bind:this={board}
      style:--cw="{cw}px"
      style:--ch="{ch}px"
      class={[
        'card-table sp-board',
        { animate, pannable: maxScroll > 0, panning: panning || (drag !== null && maxScroll > 0) },
      ]}
      aria-label="Spider table"
      onpointercancel={pointerCancel}
      onpointermove={pointerMove}
      onpointerup={pointerUp}
      role="group"
      bind:clientWidth={width}
      bind:clientHeight={height}
    >
      <!-- Empty places: the stock (tap to deal), where runs go out, and the columns. -->
      <button
        style:transform="translate({stockX}px, {bottomY}px)"
        class="slot stock"
        aria-label={game.table.stock.length ? 'Deal' : 'Stock (empty)'}
        disabled={!game.table.stock.length}
        onclick={dealStock}
        type="button"
      ></button>
      <div style:transform="translate({outX}px, {bottomY}px)" class="slot" aria-hidden="true"></div>
      {#each { length: COLUMNS } as _, col (col)}
        <div
          style:transform="translate({colX(col)}px, {tableauY}px)"
          class="slot"
          aria-hidden="true"
        ></div>
      {/each}

      {#each placed as p (p.card)}
        {@const lifting = drag?.cards.includes(p.card) ?? false}
        {@const face = faceOf(p.card, game.table.suits)}
        <button
          style:transform="translate({p.x + (lifting ? dragShift + drag!.dx : 0)}px, {p.y +
            (lifting ? drag!.dy : 0)}px)"
          style:z-index={lifting ? 1000 + p.z : p.z}
          class={[
            'card',
            {
              down: !p.up,
              red: p.up && isRed(face),
              live: p.source !== null,
              buried: p.buried,
              shake: shake.current === p.card,
              dragging: lifting,
            },
          ]}
          aria-label={p.up ? cardName(face)
          : p.source === 'stock' ? 'Deal'
          : 'Face-down card'}
          onclick={() => tap(p)}
          onpointerdown={(e) => pointerDown(e, p)}
          type="button"
        >
          {#if p.up}<CardFace card={face} />{/if}
        </button>
      {/each}
    </div>
  </div>
</GameScreen2>
