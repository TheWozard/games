<!--
  Dev menu entries (GameScreen2's `dev`) for a game that needs only these two: Win, to see the
  finished screen and Next, and Replay Deal, the same puzzle again from its seed (Solitaire's three
  games, Gradient). Loaded by the dev server only, so a build leaves this file out.
-->
<script lang="ts">
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trophy from '@lucide/svelte/icons/trophy';
  import MenuItem from './ui/MenuItem.svelte';

  /** `win` finishes the puzzle at once; `replay` makes the same puzzle again from its seed. */
  let { win, replay }: { replay: () => unknown; win: () => void } = $props();
</script>

<MenuItem icon={Trophy} label="Win" onclick={win} />
<MenuItem icon={RotateCcw} label="Replay Deal" onclick={replay} />
