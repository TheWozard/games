// FreeCell game state and moves, as a pure reducer. A deal is made from its difficulty and a seed,
// so the same deal comes out wherever it's made (in a worker: ../background.ts, or on the page).
// Cards that are safe to put up go to the foundations by themselves after every move.
import { isSeed, newSeed, seeded } from '../../shared/seed';
import {
  autoplay,
  bestTarget,
  canMove,
  COLUMNS,
  DIFFICULTIES,
  isDifficulty,
  isWon,
  move,
  winnableDeal,
  type Difficulty,
  type Source,
  type Table,
  type Target,
} from './logic';

export const STORAGE_KEY = 'games.freecell.v1';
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
  | { source: Source; target: Target; type: 'move' } // dragged to a chosen place
  | { source: Source; type: 'tap' } // send these cards to their best place
  | { type: 'undo' };

/** A new game; the same difficulty and seed always deal the same cards. */
export function newGame(difficulty: Difficulty, seed = newSeed()): Game {
  return {
    difficulty,
    seed,
    table: autoplay(winnableDeal(DIFFICULTIES[difficulty].cells, seeded(seed))),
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

const isCard = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 52;

export function isGame(value: unknown): value is Game {
  const g = value as null | Partial<Game>;
  const t = g?.table;
  if (!isDifficulty(g?.difficulty) || !isSeed(g.seed) || !t || !Array.isArray(g.history))
    return false;
  if (!Array.isArray(t.cells) || t.cells.length !== DIFFICULTIES[g.difficulty].cells) return false;
  if (
    !Array.isArray(t.foundations) ||
    t.foundations.length !== 4 ||
    !Array.isArray(t.columns) ||
    t.columns.length !== COLUMNS
  )
    return false;
  const cards = [...t.cells.filter((c) => c !== null), ...t.columns.flat()];
  return cards.every(isCard) && cards.length + t.foundations.reduce((a, n) => a + n, 0) === 52;
}

/** Records a new table, after sending up whatever is now safe to. */
function next(g: Game, table: Table): Game {
  const settled = autoplay(table);
  return {
    ...g,
    table: settled,
    history: [...g.history, g.table].slice(-HISTORY_LIMIT),
    done: isWon(settled),
  };
}

export function reducer(g: Game, action: Action): Game {
  switch (action.type) {
    case 'tap': {
      if (g.done) return g;
      const target = bestTarget(g.table, action.source);
      return target ? next(g, move(g.table, action.source, target)) : g;
    }
    case 'move': {
      if (g.done || !canMove(g.table, action.source, action.target)) return g;
      return next(g, move(g.table, action.source, action.target));
    }
    case 'undo': {
      const last = g.history.at(-1);
      if (g.done || !last) return g;
      return { ...g, table: last, history: g.history.slice(0, -1) };
    }
  }
}
