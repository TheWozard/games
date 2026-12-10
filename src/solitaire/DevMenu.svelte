<!--
  Solitaire's dev menu entries (GameScreen2's `dev`), for Klondike and FreeCell alike: shortcuts
  to the screens that are slow to reach by playing. Loaded by the dev server only, so a build
  leaves this file out.
-->
<script lang="ts">
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trophy from '@lucide/svelte/icons/trophy';
  import MenuItem from '../shared/ui/MenuItem.svelte';

  /** `win` puts every card up at once; `replay` deals the same game again from its seed. */
  let { win, replay }: { replay: () => unknown; win: () => void } = $props();
</script>

<MenuItem icon={Trophy} label="Win" onclick={win} />
<MenuItem icon={RotateCcw} label="Replay Deal" onclick={replay} />
