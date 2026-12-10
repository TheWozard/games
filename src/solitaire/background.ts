// Solitaire's deals, made in a Web Worker (worker.ts), whichever game and setting: GameScreen2's
// games never make a puzzle on the main thread, and a deal the solver can't win uses up its whole
// budget (most of a second on a phone for Spider's Hard). One worker serves all three games; a
// message names which.
import { inBackground } from '../shared/background';
import * as freecell from './freecell/game';
import * as klondike from './klondike/game';
import * as spider from './spider/game';

/** A deal for the worker: the game it's for, and what that game deals from. */
export type Message =
  | (freecell.Deal & { variant: 'freecell' })
  | (klondike.Deal & { variant: 'klondike' })
  | (spider.Deal & { variant: 'spider' });

/** The game a message deals (the worker's answer). */
export function dealt(m: Message): freecell.Game | klondike.Game | spider.Game {
  switch (m.variant) {
    case 'klondike':
      return klondike.dealt(m);
    case 'freecell':
      return freecell.dealt(m);
    case 'spider':
      return spider.dealt(m);
  }
}

function deal<T>(m: Message, here: () => T): Promise<T> {
  return inBackground(
    () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    m,
    here,
  );
}

export const dealKlondike = (d: klondike.Deal): Promise<klondike.Game> =>
  deal({ variant: 'klondike', ...d }, () => klondike.dealt(d));

export const dealFreeCell = (d: freecell.Deal): Promise<freecell.Game> =>
  deal({ variant: 'freecell', ...d }, () => freecell.dealt(d));

export const dealSpider = (d: spider.Deal): Promise<spider.Game> =>
  deal({ variant: 'spider', ...d }, () => spider.dealt(d));
