<!--
  Orbs' screen, on GameScreen2 without a `board` size: ZoomStage would take a one-finger drag to
  pan, and here a drag aims. So the board fits the stage.

  Aiming: press anywhere above the launcher and a dashed line shows where the orb would fly, to
  where it first touches (Display's Aim Line: or only its start, or with a gray orb where it would
  settle). Drag to move it, and let go to launch; slide below the launcher before letting go to
  cancel. On a touch screen the line shows only while a finger is down, so nothing left on screen
  suggests a tap would do something else. Display's Launch can instead make a touch only aim: the
  line stays when the finger lifts, and a Launch button under the board fires. With a mouse, the
  line follows the pointer and a click launches; with the Launch button, a mouse aims as a finger
  does, and a click locks the angle in. Tap the launcher (or
  the orb beside it) to swap the two. Keys: ← → aim, Space or Enter launches, S swaps.

  No undo: it's a score attack, so every shot counts (as every tap does in Mines). The header shows
  the score, and the menu's Stats the last 20 runs that ended. A run ends when an orb hangs below
  the line; Next starts another.
-->
<script lang="ts">
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import X from '@lucide/svelte/icons/x';
  import { untrack } from 'svelte';
  import { cubicIn } from 'svelte/easing';
  import Dialog from '../shared/Dialog.svelte';
  import GameScreen2 from '../shared/GameScreen2.svelte';
  import { PALETTE, PALETTE_NAMES } from '../shared/palette';
  import { formatSeed } from '../shared/seed';
  import { loadSettings, saveSetting, type Settings as Prefs } from '../shared/settings';
  import { loadJSON, saveJSON } from '../shared/storage';
  import Button from '../shared/ui/Button.svelte';
  import Choice from '../shared/ui/Choice.svelte';
  import MenuItem from '../shared/ui/MenuItem.svelte';
  import MenuSection from '../shared/ui/MenuSection.svelte';
  import PickGroup from '../shared/ui/PickGroup.svelte';
  import Slider from '../shared/ui/Slider.svelte';
  import { dealInBackground } from './background';
  import {
    isRuns,
    KEEP_RUNS,
    nextDeal,
    record,
    reducer,
    RUNS_KEY,
    STORAGE_KEY,
    type Action,
    type Deal,
    type Game,
    type Run,
  } from './game';
  import {
    aimAt,
    centerOf,
    clampAngle,
    COLOR_COUNTS,
    COLS,
    DEADLINE,
    describe,
    HEIGHT,
    LAUNCHER,
    MAX_SHOTS,
    MIN_SHOTS,
    orbsOf,
    trace,
    type Point,
    type Settings,
  } from './logic';

  // The run to start on: the saved one, or one App.svelte started.
  let { initial }: { initial: Game } = $props();
  let game = $state.raw(untrack(() => initial));
  const dispatch = (action: Action) => (game = reducer(game, action));

  $effect(() => saveJSON(STORAGE_KEY, game));

  // The last few runs that ended, newest first, for Stats: each added once, as it ends.
  let runs = $state.raw<readonly Run[]>(loadJSON(RUNS_KEY, isRuns) ?? []);
  $effect(() => {
    const next = record(runs, game, Date.now());
    if (next === runs) return;
    runs = next;
    saveJSON(RUNS_KEY, runs);
  });
  const day = (at: number) =>
    new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  // Every run is started in a worker (background.ts).
  const deal = (next: Deal) =>
    dealInBackground(next).then((g) => {
      game = g;
      aim = null;
    });

  // What the menu's Details copies: what starts this run again.
  const puzzle = $derived(`${formatSeed(game.seed)} · ${describe(game)}`);

  // Stats (from the menu): the last runs that ended.
  let showingStats = $state(false);

  // Customize's picks, starting on the current run's: colors and shots, each on its own.
  let picked = $state<Settings>({ colors: 4, shots: 8 });

  // Dev menu entries (DevMenu.svelte): loaded by the dev server only, so a build leaves them out.
  let DevMenu = $state.raw<typeof import('./DevMenu.svelte').default>();
  if (import.meta.env.DEV) void import('./DevMenu.svelte').then((m) => (DevMenu = m.default));

  // ---- Drawing ----

  const R = 0.47; // an orb's radius (one orb is 1 across)
  const NEXT_AT: Point = { x: LAUNCHER.x - 1.5, y: LAUNCHER.y + 0.2 };
  const shown = $derived(orbsOf(game.field).map((o) => ({ ...o, ...centerOf(game.field, o) })));
  const dropped = $derived(new Set(game.last?.dropped));
  const shots = $derived(game.shots);
  // The dots for shots left before a new row, as close as it takes to fit right of the launcher.
  const dotStep = $derived(Math.min(0.32, (COLS - 0.3 - (LAUNCHER.x + 1.2)) / (shots - 1)));

  /** How an orb leaves: popped in place, or dropped off the bottom. */
  function vanish(_node: Element, { x, y, fall }: { fall: boolean; x: number; y: number }) {
    return fall ?
        {
          duration: 520,
          easing: cubicIn,
          css: (t: number, u: number) =>
            `transform: translate(${x}px, ${y + u * 7}px); opacity: ${Math.min(1, t * 2)}`,
        }
      : {
          duration: 220,
          css: (t: number, u: number) =>
            `transform: translate(${x}px, ${y}px) scale(${1 + u * 0.4}); opacity: ${t}`,
        };
  }

  // ---- Aiming and launching ----

  let svg = $state<SVGSVGElement>();
  let svgWidth = $state(0); // on screen, in pixels

  // The outline where a shot would settle is dashed like the aim line (orbs.css --aim-dash, 8 on,
  // 8 off), but in a whole number of dashes, stretched a little to fit, so they're even all round
  // instead of one odd one where it closes. Dashes are in screen pixels (non-scaling-stroke).
  const DASH_PERIOD = 16;
  const ghostDash = $derived.by(() => {
    const around = 2 * Math.PI * R * (svgWidth / COLS);
    if (!around) return null;
    const half = around / Math.max(3, Math.round(around / DASH_PERIOD)) / 2;
    return `${half} ${half}`;
  });
  let aim = $state<null | number>(null);
  let flight = $state<null | (Point & { color: number })>(null);
  // How the aim line looks: set in the Display dialog (from the menu), and changed at once (saved
  // for next time too).
  let prefs = $state.raw(loadSettings());
  const AIMS: [Prefs['orbsAim'], string, string][] = [
    ['short', 'Short', 'just the start'],
    ['full', 'Full', 'to where it hits'],
    ['orb', 'Orb', 'and where it lands'],
  ];
  const LAUNCHES: [Prefs['orbsLaunch'], string, string][] = [
    ['release', 'On Release', 'lift to launch'],
    ['button', 'Button', 'touch aims, a button fires'],
  ];
  // Touches only aim, and the Launch button fires.
  const byButton = $derived(prefs.orbsLaunch === 'button');

  // The aim line, as Display sets it: Full runs to where the orb first touches; Short, only its
  // first SHORT orbs' widths; Orb adds a gray orb in the cell it would settle in.
  const SHORT = 2.5;
  const aimed = $derived(aim === null || flight || game.over ? null : trace(game.field, aim));
  const guide = $derived(
    aimed && (prefs.orbsAim === 'short' ? cut(aimed.path, SHORT) : aimed.path),
  );
  const ghost = $derived(
    aimed && prefs.orbsAim === 'orb' ? centerOf(game.field, aimed.cell) : null,
  );

  /** The start of a path, `length` along it (all of it, if it's shorter). */
  function cut(path: Point[], length: number): Point[] {
    const out = [path[0]];
    for (let k = 1; k < path.length; k++) {
      const [a, b] = [path[k - 1], path[k]];
      const leg = Math.hypot(b.x - a.x, b.y - a.y);
      if (leg >= length) {
        out.push({ x: a.x + ((b.x - a.x) * length) / leg, y: a.y + ((b.y - a.y) * length) / leg });
        return out;
      }
      out.push(b);
      length -= leg;
    }
    return out;
  }

  const toBoard = (e: PointerEvent): Point => {
    const r = svg!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * COLS,
      y: ((e.clientY - r.top) / r.height) * HEIGHT,
    };
  };
  const near = (p: Point, q: Point, d: number) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < d * d;

  /** Flies the orb along its path, then lands it. */
  function launch(angle: number) {
    if (flight || game.over) return;
    // Along the aim line to where it touches, then into the cell it settles in.
    const shot = trace(game.field, angle);
    const path = [...shot.path, centerOf(game.field, shot.cell)];
    const color = game.current;
    const legs = path.slice(1).map((p, k) => Math.hypot(p.x - path[k].x, p.y - path[k].y));
    const total = legs.reduce((a, b) => a + b, 0);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || total === 0)
      return dispatch({ type: 'shoot', angle });
    const SPEED = 28; // orbs a second
    const start = performance.now();
    flight = { ...path[0], color };
    const frame = (now: number) => {
      let d = Math.min(total, ((now - start) / 1000) * SPEED);
      if (d >= total) {
        flight = null;
        dispatch({ type: 'shoot', angle });
        return;
      }
      let k = 0;
      while (d > legs[k]) d -= legs[k++];
      const [a, b] = [path[k], path[k + 1]];
      flight = {
        x: a.x + ((b.x - a.x) * d) / legs[k],
        y: a.y + ((b.y - a.y) * d) / legs[k],
        color,
      };
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // A press: `swap` if it began on the launcher; `moved`, once it's gone far enough to be a drag;
  // `touch`, unless it's a mouse (on release, the aim line goes when the finger lifts; with the
  // Launch button, a touch only aims and the line stays). With the Launch button a mouse counts as
  // a touch: its click locks the angle in.
  let press: null | {
    id: number;
    moved: boolean;
    swap: boolean;
    touch: boolean;
    x: number;
    y: number;
  } = null;

  function pointerDown(e: PointerEvent) {
    if (game.over || flight || press) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = toBoard(e);
    const swap = near(p, LAUNCHER, 0.8) || near(p, NEXT_AT, 0.7);
    const touch = e.pointerType !== 'mouse' || byButton;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, swap, touch };
    if (!swap) aim = aimAt(p);
    svg?.setPointerCapture?.(e.pointerId);
  }

  function pointerMove(e: PointerEvent) {
    if (!press) {
      // A mouse hovering aims, unless a click locks the aim in (the Launch button).
      if (e.pointerType === 'mouse' && !byButton && !game.over && !flight) aim = aimAt(toBoard(e));
      return;
    }
    if (e.pointerId !== press.id) return;
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 8)
      press.moved = true;
    if (press.moved) {
      press.swap = false;
      aim = aimAt(toBoard(e));
    }
  }

  function pointerUp(e: PointerEvent) {
    if (e.pointerId !== press?.id) return;
    const p = press;
    press = null;
    if (p.swap) {
      if (p.touch && !byButton) aim = null;
      return dispatch({ type: 'swap' });
    }
    if (p.touch && byButton) return; // aimed: the Launch button fires
    const angle = aim;
    if (p.touch) aim = null;
    if (angle !== null) launch(angle); // let go below the launcher: no shot
  }

  // A press taken away (by the system, say): no shot, and on touch no line left behind.
  function pointerCancel() {
    if (press?.touch && !byButton) aim = null;
    press = null;
  }

  function onKey(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]') || game.over || flight) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      aim = clampAngle((aim ?? Math.PI / 2) + (e.key === 'ArrowLeft' ? 0.03 : -0.03));
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      launch(aim ?? Math.PI / 2);
    } else if (e.key === 's') {
      dispatch({ type: 'swap' });
    }
  }
</script>

<svelte:document onkeydown={onKey} />

<GameScreen2
  finished={game.over}
  onnext={() => deal(nextDeal(game))}
  onopennew={() => (picked = { colors: game.colors, shots: game.shots })}
  onstart={(value) => (value === 'start' ? deal(nextDeal(picked)) : Promise.resolve())}
  {puzzle}
  subtitle={describe(game)}
  title="Orbs"
>
  {#snippet status()}
    <span class="orbs-score" aria-label="Score {game.score}">
      {game.score.toLocaleString('en-US')}
    </span>
  {/snippet}
  {#snippet picker()}
    <PickGroup title="Colors">
      {#each COLOR_COUNTS as n (n)}
        <Choice
          label={String(n)}
          onclick={() => (picked.colors = n)}
          pressed={picked.colors === n}
        />
      {/each}
    </PickGroup>
    <!-- Shots that pop nothing before a new row pushes in: fewer is harder. -->
    <Slider
      ends={['harder', 'easier']}
      max={MAX_SHOTS}
      min={MIN_SHOTS}
      title="Shots per Row"
      bind:value={picked.shots}
    />
  {/snippet}
  {#snippet controls()}
    {#if byButton && !game.over}
      <Button
        class="orbs-launch"
        disabled={aim === null || !!flight}
        onclick={() => aim !== null && launch(aim)}
        primary
      >
        Launch
      </Button>
    {/if}
  {/snippet}
  {#snippet settings()}
    <PickGroup title="Launch">
      {#each LAUNCHES as [value, label, detail] (value)}
        <Choice
          {detail}
          {label}
          onclick={() => (prefs = saveSetting('orbsLaunch', value))}
          pressed={prefs.orbsLaunch === value}
        />
      {/each}
    </PickGroup>
    <PickGroup title="Aim Line">
      {#each AIMS as [value, label, detail] (value)}
        <Choice
          {detail}
          {label}
          onclick={() => (prefs = saveSetting('orbsAim', value))}
          pressed={prefs.orbsAim === value}
        />
      {/each}
    </PickGroup>
  {/snippet}
  {#snippet menu()}
    <MenuSection>
      <MenuItem icon={ChartColumn} label="Stats" onclick={() => (showingStats = true)} />
    </MenuSection>
  {/snippet}
  {#snippet dev()}
    {#if DevMenu}<DevMenu {deal} {game} set={(g) => (game = g)} />{/if}
  {/snippet}

  <div style:--ratio={COLS / HEIGHT} class={['board-area', 'orbs-area', { 'by-button': byButton }]}>
    <svg
      bind:this={svg}
      class={['orbs-board', { over: game.over }]}
      aria-label="Orbs: {PALETTE_NAMES[game.current]} to launch, {PALETTE_NAMES[game.next]} next"
      onlostpointercapture={pointerCancel}
      onpointercancel={pointerCancel}
      onpointerdown={pointerDown}
      onpointerleave={(e) => {
        if (e.pointerType === 'mouse' && !press && !byButton) aim = null;
      }}
      onpointermove={pointerMove}
      onpointerup={pointerUp}
      role="group"
      viewBox="0 0 {COLS} {HEIGHT}"
      bind:clientWidth={svgWidth}
    >
      <line class="orbs-deadline" x1="0.15" x2={COLS - 0.15} y1={DEADLINE} y2={DEADLINE} />
      {#if guide}
        <polyline class="orbs-guide" points={guide.map((p) => `${p.x},${p.y}`).join(' ')} />
      {/if}
      {#if ghost}
        <circle
          style:stroke-dasharray={ghostDash}
          class="orbs-ghost"
          cx={ghost.x}
          cy={ghost.y}
          r={R}
        />
      {/if}

      {#each shown as o (o.orb.id)}
        <g
          style:transform="translate({o.x}px, {o.y}px)"
          class="orb"
          out:vanish={{ x: o.x, y: o.y, fall: dropped.has(o.orb.id) }}
        >
          <circle fill={PALETTE[o.orb.color]} r={R} />
        </g>
      {/each}

      {#if flight}
        <g style:transform="translate({flight.x}px, {flight.y}px)" class="orb flying">
          <circle fill={PALETTE[flight.color]} r={R} />
        </g>
      {/if}

      <!-- The launcher: the orb to launch, the next one beside it, and a dot per shot left before
           a new row pushes in. -->
      {#if !game.over}
        <g class="orbs-launcher">
          {#if !flight}
            <g style:transform="translate({LAUNCHER.x}px, {LAUNCHER.y}px)" class="orb">
              <circle fill={PALETTE[game.current]} r={R} />
            </g>
          {/if}
          <g style:transform="translate({NEXT_AT.x}px, {NEXT_AT.y}px)" class="orb next">
            <circle fill={PALETTE[game.next]} r={R * 0.7} />
          </g>
          {#each { length: shots } as _, k (k)}
            <circle
              class={['orbs-shot', { used: k >= shots - game.misses }]}
              cx={LAUNCHER.x + 1.2 + k * dotStep}
              cy={LAUNCHER.y + 0.2}
              r="0.1"
            />
          {/each}
        </g>
      {/if}
    </svg>
  </div>
</GameScreen2>

<Dialog class="orbs-stats" onclose={() => (showingStats = false)} open={showingStats}>
  <h2>Stats</h2>
  <h3 class="pick-title">Last {KEEP_RUNS} Games</h3>
  {#if runs.length}
    <!-- Newest first: the score, then the settings and the day it ended. -->
    <ol>
      {#each runs as run (run.seed)}
        <li>
          <strong>{run.score.toLocaleString('en-US')}</strong>
          <span>{describe(run)} · {day(run.at)}</span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="orbs-none">No games finished yet.</p>
  {/if}
  <!-- Drawn in the top corner. -->
  <button class="dialog-close" aria-label="Close" type="submit" value="">
    <X aria-hidden="true" strokeWidth={2.4} />
  </button>
</Dialog>
