<!--
  Orbs' dev menu entries (GameScreen2's `dev`): shortcuts to what's slow to reach by playing. Loaded
  by the dev server only (Orbs.svelte), so a build leaves this file out.
-->
<script lang="ts">
  import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Skull from '@lucide/svelte/icons/skull';
  import MenuItem from '../shared/ui/MenuItem.svelte';
  import { pushed, replayOf, type Deal, type Game } from './game';

  let {
    game,
    set,
    deal,
  }: { deal: (deal: Deal) => unknown; game: Game; set: (game: Game) => void } = $props();

  /** Rows push in until one crosses the line. */
  function end() {
    let g = game;
    while (!g.over) g = pushed(g);
    set(g);
  }
</script>

<MenuItem icon={ArrowDownToLine} label="Push Row" onclick={() => set(pushed(game))} />
<MenuItem icon={Skull} label="End Run" onclick={end} />
<MenuItem icon={RotateCcw} label="Replay Deal" onclick={() => deal(replayOf(game))} />
