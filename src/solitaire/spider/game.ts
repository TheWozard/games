// Spider game state and moves, as a pure reducer. A deal is made from its difficulty and a seed,
// so the same deal comes out wherever it's made (in a worker: ../background.ts, or on the page).
import { isSeed, newSeed, seeded } from '../../shared/seed';
import {
  bestTarget,
  canDeal,
  canMove,
  COLUMNS,
  dealRow,
  DIFFICULTIES,
  isDifficulty,
  isWon,
  move,
  winnableDeal,
  type Difficulty,
  type Source,
  type Table,
} from './logic';

export const STORAGE_KEY = 'games.spider.v1';
const HISTORY_LIMIT = 400;

export interface Game {
  difficulty: Difficulty;
  done: boolean;
  history: Table[]; // tables before each move, for undo
  /** What the deal was made from: the same difficulty and seed deal the same cards. */
  seed: number;
  table: Table;
}

export type Action =
  | { source: Source; to: number; type: 'move' } // dragged onto a chosen column
  | { source: Source; type: 'tap' } // send these cards to their best place
  | { type: 'deal' } // a card from the stock onto every column
  | { type: 'undo' };

/** A new game; the same difficulty and seed always deal the same cards. */
export function newGame(difficulty: Difficulty, seed = newSeed()): Game {
  return {
    difficulty,
    seed,
    table: winnableDeal(DIFFICULTIES[difficulty].suits, seeded(seed)),
    history: [],
    done: false,
  };
}

/** What a new game is dealt from: picked on the page, dealt in a worker (../background.ts). */
export interface Deal {
  difficulty: Difficulty;
  seed: number;
}

export const nextDeal = (difficulty: Difficulty): Deal => ({ difficulty, seed: newSeed() });
export const replayOf = (g: Game): Deal => ({ difficulty: g.difficulty, seed: g.seed });
export const dealt = ({ difficulty, seed }: Deal): Game => newGame(difficulty, seed);

const isCard = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 104;
const isCards = (a: unknown): a is number[] => Array.isArray(a) && a.every(isCard);

export function isGame(value: unknown): value is Game {
  const g = value as null | Partial<Game>;
  const t = g?.table;
  if (!isDifficulty(g?.difficulty) || !isSeed(g.seed) || !t || !Array.isArray(g.history))
    return false;
  if (t.suits !== DIFFICULTIES[g.difficulty].suits || !isCards(t.stock) || !Array.isArray(t.out))
    return false;
  if (!Array.isArray(t.columns) || t.columns.length !== COLUMNS) return false;
  if (!t.columns.every((c) => isCards(c?.down) && isCards(c.up)) || !t.out.every(isCards))
    return false;
  const cards = [...t.stock, ...t.out.flat(), ...t.columns.flatMap((c) => [...c.down, ...c.up])];
  return cards.length === 104 && new Set(cards).size === 104;
}

/** Records a new table. */
function next(g: Game, table: Table): Game {
  return {
    ...g,
    table,
    history: [...g.history, g.table].slice(-HISTORY_LIMIT),
    done: isWon(table),
  };
}

export function reducer(g: Game, action: Action): Game {
  switch (action.type) {
    case 'tap': {
      if (g.done) return g;
      const to = bestTarget(g.table, action.source);
      return to === null ? g : next(g, move(g.table, action.source, to));
    }
    case 'move': {
      if (g.done || !canMove(g.table, action.source, action.to)) return g;
      return next(g, move(g.table, action.source, action.to));
    }
    case 'deal': {
      if (g.done || !canDeal(g.table)) return g;
      return next(g, dealRow(g.table));
    }
    case 'undo': {
      const last = g.history.at(-1);
      if (g.done || !last) return g;
      return { ...g, table: last, history: g.history.slice(0, -1) };
    }
  }
}
