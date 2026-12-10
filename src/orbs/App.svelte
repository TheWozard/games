<!--
  The page: the saved run, or, on a first visit (or after a save that no longer fits), a new one
  started in the background. The screen (Orbs.svelte) starts once there's a run to show.
-->
<script lang="ts">
  import { loadJSON } from '../shared/storage';
  import { dealInBackground } from './background';
  import { isGame, nextDeal, STORAGE_KEY } from './game';
  import { DEFAULT_SETTINGS } from './logic';
  import Orbs from './Orbs.svelte';

  const saved = loadJSON(STORAGE_KEY, isGame);
  let first = $state.raw(saved);
  if (!saved) void dealInBackground(nextDeal(DEFAULT_SETTINGS)).then((g) => (first = g));
</script>

{#if first}<Orbs initial={first} />{/if}
