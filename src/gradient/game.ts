// Gradient game state and moves, as a pure reducer. A puzzle is made from its settings and a seed,
// so the same one comes out wherever it's made (in a worker: background.ts, or on the page).
import { isSeed, newSeed, seeded } from '../shared/seed';
import {
  corners,
  fixedTiles,
  isPattern,
  isSize,
  PATTERNS,
  shuffled,
  SIZES,
  type Lab,
  type Pattern,
  type Size,
} from './logic';

export const STORAGE_KEY = 'games.gradient.v1';
const HISTORY_LIMIT = 500;

export interface Settings {
  pattern: Pattern;
  size: Size;
}

export interface Game extends Settings {
  cols: number;
  corners: Lab[];
  done: boolean;
  fixed: boolean[]; // per position
  history: [number, number][]; // swaps made, for undo
  order: number[]; // tile id at each position; a tile's id is its home position
  rows: number;
  /** What the puzzle was made from: the same settings and seed make the same tiles. */
  seed: number;
  selected: null | number; // position of the first tile picked for a swap
}

export type Action =
  { from: number; to: number; type: 'swap' } | { pos: number; type: 'tap' } | { type: 'undo' };

export const DEFAULT: Settings = { size: 'small', pattern: 'checker' };

/** A new game; the same settings and seed always make the same tiles. */
export function newGame({ size, pattern }: Settings, seed = newSeed()): Game {
  const { cols, rows } = SIZES[size];
  const random = seeded(seed);
  const fixed = fixedTiles(cols, rows, pattern, random);
  return {
    size,
    pattern,
    seed,
    cols,
    rows,
    corners: corners(random),
    fixed,
    order: shuffled(fixed, random),
    selected: null,
    history: [],
    done: false,
  };
}

/** What a new game is made from: picked on the page, made in a worker (background.ts). */
export interface Deal extends Settings {
  seed: number;
}

export const nextDeal = ({ size, pattern }: Settings): Deal => ({ size, pattern, seed: newSeed() });
export const replayOf = (g: Game): Deal => ({ size: g.size, pattern: g.pattern, seed: g.seed });
export const dealt = ({ seed, ...settings }: Deal): Game => newGame(settings, seed);

export const describe = ({ size, pattern }: Settings) =>
  `${SIZES[size].cols}×${SIZES[size].rows} · ${PATTERNS[pattern].label}`;

export function isGame(value: unknown): value is Game {
  const g = value as null | Partial<Game>;
  if (!isSize(g?.size) || !isPattern(g.pattern) || !isSeed(g.seed)) return false;
  const { cols, rows } = SIZES[g.size];
  const n = cols * rows;
  return (
    g.cols === cols &&
    g.rows === rows &&
    g.corners?.length === 4 &&
    g.fixed?.length === n &&
    g.order?.length === n &&
    new Set(g.order).size === n &&
    Array.isArray(g.history)
  );
}

function swap(g: Game, from: number, to: number, record = true): Game {
  const order = g.order.slice();
  [order[from], order[to]] = [order[to], order[from]];
  const done = order.every((id, pos) => id === pos);
  return {
    ...g,
    order,
    selected: null,
    history:
      record ? [...g.history, [from, to] as [number, number]].slice(-HISTORY_LIMIT) : g.history,
    done,
  };
}

export function reducer(g: Game, action: Action): Game {
  switch (action.type) {
    case 'tap': {
      const p = action.pos;
      if (g.done || g.fixed[p]) return g;
      if (g.selected === null) return { ...g, selected: p };
      if (g.selected === p) return { ...g, selected: null };
      return swap(g, g.selected, p);
    }
    case 'swap': {
      const { from, to } = action;
      if (g.done || from === to || g.fixed[from] || g.fixed[to]) return g;
      return swap(g, from, to);
    }
    case 'undo': {
      const last = g.history.at(-1);
      if (g.done || !last) return g;
      return { ...swap(g, last[0], last[1], false), history: g.history.slice(0, -1) };
    }
  }
}

export interface Line {
  correct: boolean; // every tile in it is home
  fixed: boolean; // every tile in it is fixed, so it's always correct (no marker shown)
}

/** For each row and column: whether it's complete, and whether it's made only of fixed tiles. */
export function lines(g: Game): { cols: Line[]; rows: Line[] } {
  const line = (cells: number[]): Line => ({
    correct: cells.every((p) => g.order[p] === p),
    fixed: cells.every((p) => g.fixed[p]),
  });
  const range = (n: number) => [...Array(n).keys()];
  return {
    rows: range(g.rows).map((r) => line(range(g.cols).map((c) => r * g.cols + c))),
    cols: range(g.cols).map((c) => line(range(g.rows).map((r) => r * g.cols + c))),
  };
}
