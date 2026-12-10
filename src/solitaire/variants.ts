// Solitaire is three games on one page: Klondike, FreeCell and Spider. The Customize dialog lists
// the settings of all three, each as "<variant>:<setting>"; the page remembers which one was played
// last, and each keeps its own saved game (games.solitaire.v1, games.freecell.v1, games.spider.v1).
import type { Wait } from '../shared/wait';
import { DIFFICULTIES as FREECELL } from './freecell/logic';
import { DIFFICULTIES as SPIDER } from './spider/logic';

/** Klondike's difficulty names, by how many cards a draw turns over. */
export const KLONDIKE = { 1: 'Easy', 3: 'Classic' } as const;

export const VARIANT_KEY = 'games.solitaire.variant.v1';

export const VARIANTS = ['klondike', 'freecell', 'spider'] as const;
export type Variant = (typeof VARIANTS)[number];
export const isVariant = (value: unknown): value is Variant => VARIANTS.includes(value as Variant);

/** Each game's name, and its New Game choices under a heading. */
export const GAMES: Record<
  Variant,
  { label: string; options: { detail: string; label: string; value: string }[]; title: string }
> = {
  klondike: {
    label: 'Klondike',
    title: 'Difficulty',
    options: [
      { value: 'klondike:1', label: KLONDIKE[1], detail: 'draw 1' },
      { value: 'klondike:3', label: KLONDIKE[3], detail: 'draw 3' },
    ],
  },
  freecell: {
    label: 'FreeCell',
    title: 'Difficulty',
    options: Object.entries(FREECELL).map(([key, d]) => ({
      value: `freecell:${key}`,
      label: d.label,
      detail: `${d.cells} cells`,
    })),
  },
  spider: {
    label: 'Spider',
    title: 'Difficulty',
    options: Object.entries(SPIDER).map(([key, d]) => ({
      value: `spider:${key}`,
      label: d.label,
      detail: d.suits === 1 ? '1 suit' : `${d.suits} suits`,
    })),
  },
};

/** Every Customize choice, for all three games. */
export const OPTIONS = VARIANTS.flatMap((v) => GAMES[v].options);

/** A choice's game and setting, or null if it isn't one of OPTIONS. */
export function parse(value: string): null | { setting: string; variant: Variant } {
  if (!OPTIONS.some((o) => o.value === value)) return null;
  const [variant, setting] = value.split(':');
  return { variant: variant as Variant, setting };
}

/**
 * How long a choice takes to deal (Play and Next turn red for a slow one). Spider's Hard deals are
 * the only slow ones: the solver wins about half the random deals it tries, in a fifth of a second
 * each on a laptop, so a deal can take a second or more on a phone.
 */
export const waitOf = (value: string): Wait => (value === 'spider:hard' ? 'slower' : 'quick');

/** What a game screen is given by the page. */
export interface VariantProps<G> {
  /** The game to start on: the saved one, or one the page dealt. */
  initial: G;
  /** Called with a Customize choice for the other game: deals it, then shows it. */
  onswitch: (value: string) => Promise<unknown>;
}
