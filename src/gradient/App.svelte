<!--
  The page: the saved game, or, on a first visit (or after a save that no longer fits), a new one
  made in the background. The screen (Gradient.svelte) starts once there's a game to show.
-->
<script lang="ts">
  import { loadJSON } from '../shared/storage';
  import { dealInBackground } from './background';
  import { DEFAULT, isGame, nextDeal, STORAGE_KEY } from './game';
  import Gradient from './Gradient.svelte';

  const saved = loadJSON(STORAGE_KEY, isGame);
  let first = $state.raw(saved);
  if (!saved) void dealInBackground(nextDeal(DEFAULT)).then((g) => (first = g));
</script>

{#if first}<Gradient initial={first} />{/if}
