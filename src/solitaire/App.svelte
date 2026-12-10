<!--
  The Solitaire page: Klondike, FreeCell or Spider, whichever was played last, switched from
  Customize. It shows that game's save, or, on a first visit (or after a save that no longer fits),
  a new one dealt in the background; the screen starts once there's a game to show. Picking another
  game in Customize deals one of it the same way, then swaps the screen.
-->
<script lang="ts">
  import { loadJSON, saveJSON } from '../shared/storage';
  import { dealFreeCell, dealKlondike, dealSpider } from './background';
  import FreeCell from './freecell/FreeCell.svelte';
  import * as freecell from './freecell/game';
  import { isDifficulty as isFreeCellDifficulty } from './freecell/logic';
  import * as klondike from './klondike/game';
  import Klondike from './klondike/Solitaire.svelte';
  import * as spider from './spider/game';
  import { isDifficulty as isSpiderDifficulty } from './spider/logic';
  import Spider from './spider/Spider.svelte';
  import { isVariant, parse, VARIANT_KEY } from './variants';

  type Shown =
    | { game: freecell.Game; variant: 'freecell' }
    | { game: klondike.Game; variant: 'klondike' }
    | { game: spider.Game; variant: 'spider' };

  let shown = $state.raw<null | Shown>(null);

  const showKlondike = (game: klondike.Game) => (shown = { variant: 'klondike', game });
  const showFreeCell = (game: freecell.Game) => (shown = { variant: 'freecell', game });
  const showSpider = (game: spider.Game) => (shown = { variant: 'spider', game });

  const variant = loadJSON(VARIANT_KEY, isVariant) ?? 'klondike';
  if (variant === 'klondike') {
    const saved = loadJSON(klondike.STORAGE_KEY, klondike.isGame);
    if (saved) showKlondike(saved);
    else void dealKlondike(klondike.nextDeal(1)).then(showKlondike);
  } else if (variant === 'freecell') {
    const saved = loadJSON(freecell.STORAGE_KEY, freecell.isGame);
    if (saved) showFreeCell(saved);
    else void dealFreeCell(freecell.nextDeal('classic')).then(showFreeCell);
  } else {
    const saved = loadJSON(spider.STORAGE_KEY, spider.isGame);
    if (saved) showSpider(saved);
    else void dealSpider(spider.nextDeal('easy')).then(showSpider);
  }

  $effect(() => {
    if (shown) saveJSON(VARIANT_KEY, shown.variant);
  });

  function onswitch(value: string): Promise<unknown> {
    const choice = parse(value);
    if (choice?.variant === 'klondike' && (choice.setting === '1' || choice.setting === '3'))
      return dealKlondike(klondike.nextDeal(Number(choice.setting) as 1 | 3)).then(showKlondike);
    if (choice?.variant === 'freecell' && isFreeCellDifficulty(choice.setting))
      return dealFreeCell(freecell.nextDeal(choice.setting)).then(showFreeCell);
    if (choice?.variant === 'spider' && isSpiderDifficulty(choice.setting))
      return dealSpider(spider.nextDeal(choice.setting)).then(showSpider);
    return Promise.resolve();
  }
</script>

{#if shown?.variant === 'klondike'}
  <Klondike initial={shown.game} {onswitch} />
{:else if shown?.variant === 'freecell'}
  <FreeCell initial={shown.game} {onswitch} />
{:else if shown?.variant === 'spider'}
  <Spider initial={shown.game} {onswitch} />
{/if}
