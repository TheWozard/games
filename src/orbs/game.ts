// Orbs game state and shots, as a pure reducer. A run is made from its settings and a seed, and
// every orb after that comes from the same stream (its state saved with the game), so the same
// seed and the same shots always play out the same way.
import { isSeed, newSeed } from '../shared/seed';
import {
  colorsLeft,
  COLS,
  isOver,
  isSettings,
  land,
  launchColor,
  orbsOf,
  pushRow,
  stream,
  trace,
  widthOf,
  type Field,
  type Settings,
  type Stream,
} from './logic';

export const STORAGE_KEY = 'games.orbs.v1';
/** The last few finished runs, newest first (Stats). */
export const RUNS_KEY = 'games.orbs.runs.v1';

/** Rows a run starts with, and a cleared board fills back to. */
const START_ROWS = 5;
/** Points: per orb popped; per orb dropped, times how many dropped; for clearing the board. */
const POP = 10;
const DROP = 10;
const CLEAR = 1000;
/** The most a streak of popping shots multiplies a shot's points by. */
const MAX_COMBO = 5;

export interface Game extends Settings {
  /** Shots in a row that popped something (each one's points are multiplied by it, up to MAX_COMBO). */
  combo: number;
  current: number; // the color in the launcher
  field: Field;
  /** How the last shot's orbs left (by id): popped where they were, or dropped. For the screen. */
  last: null | { dropped: number[]; popped: number[] };
  /** Shots that popped nothing since the last new row: at `shots`, one pushes in. */
  misses: number;
  next: number; // the color after it
  nextId: number; // the id the next orb gets
  over: boolean;
  rand: number; // the random stream's state
  score: number;
  /** What the run was made from: the same settings and seed start the same way. */
  seed: number;
}

export type Action = { angle: number; type: 'shoot' } | { type: 'swap' };

function fill(field: Field, colors: number, random: Stream, nextId: number) {
  for (let k = 0; k < START_ROWS; k++) {
    field = pushRow(field, colors, random, nextId);
    nextId += field.rows[0].length;
  }
  return { field, nextId };
}

/** A new run; the same settings and seed always start the same way. */
export function newGame({ colors, shots }: Settings, seed = newSeed()): Game {
  const random = stream(seed);
  const { field, nextId } = fill({ parity: 0, rows: [] }, colors, random, 0);
  const current = launchColor(field, colors, random);
  const next = launchColor(field, colors, random);
  return {
    colors,
    shots,
    seed,
    rand: random.state,
    field,
    current,
    next,
    nextId,
    misses: 0,
    combo: 0,
    score: 0,
    over: false,
    last: null,
  };
}

/** What a new run is made from: picked on the page, made in a worker (background.ts). */
export interface Deal extends Settings {
  seed: number;
}
export const nextDeal = ({ colors, shots }: Settings): Deal => ({ colors, shots, seed: newSeed() });
export const replayOf = (g: Game): Deal => ({ colors: g.colors, shots: g.shots, seed: g.seed });
export const dealt = ({ seed, ...settings }: Deal): Game => newGame(settings, seed);

/** A new row pushed in at the top (every few shots that pop nothing; the dev menu too). */
export function pushed(g: Game): Game {
  const random = stream(g.rand);
  const field = pushRow(g.field, g.colors, random, g.nextId);
  return {
    ...g,
    field,
    nextId: g.nextId + field.rows[0].length,
    rand: random.state,
    misses: 0,
    over: isOver(field),
    last: null,
  };
}

export function reducer(g: Game, action: Action): Game {
  if (g.over) return g;
  switch (action.type) {
    case 'swap':
      return g.current === g.next ? g : { ...g, current: g.next, next: g.current, last: null };
    case 'shoot': {
      const { colors, shots } = g;
      const random = stream(g.rand);
      const { cell } = trace(g.field, action.angle);
      const landing = land(g.field, cell, { color: g.current, id: g.nextId });
      let field = landing.field;
      let nextId = g.nextId + 1;
      const popped = landing.popped.length;
      const dropped = landing.dropped.length;
      const combo = popped ? g.combo + 1 : 0;
      let score = g.score + (popped * POP + dropped * dropped * DROP) * Math.min(combo, MAX_COMBO);
      let misses = popped ? g.misses : g.misses + 1;
      if (!orbsOf(field).length) {
        // Cleared: a bonus, and a fresh board.
        score += CLEAR;
        ({ field, nextId } = fill(field, colors, random, nextId));
        misses = 0;
      } else if (misses >= shots) {
        field = pushRow(field, colors, random, nextId);
        nextId += field.rows[0].length;
        misses = 0;
      }
      // The launcher only offers colors still on the board.
      const left = colorsLeft(field, colors);
      const current = left.includes(g.next) ? g.next : launchColor(field, colors, random);
      const next = launchColor(field, colors, random);
      return {
        ...g,
        field,
        nextId,
        current,
        next,
        combo,
        score,
        misses,
        rand: random.state,
        over: isOver(field),
        last: {
          popped: landing.popped.map((o) => o.orb.id),
          dropped: landing.dropped.map((o) => o.orb.id),
        },
      };
    }
  }
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
const isIds = (a: unknown) => Array.isArray(a) && a.every(isCount);

export function isGame(value: unknown): value is Game {
  const g = value as null | Partial<Game>;
  if (!g || !isSettings(value) || !isSeed(g.seed) || !isSeed(g.rand)) return false;
  const { colors } = value;
  const isColor = (c: unknown) => isCount(c) && c < colors;
  const f = g.field;
  if (!f || (f.parity !== 0 && f.parity !== 1) || !Array.isArray(f.rows)) return false;
  const rowsFit = f.rows.every(
    (row, r) =>
      Array.isArray(row) &&
      row.length === widthOf(f, r) &&
      row.every((o) => o === null || (isColor(o.color) && isCount(o.id))),
  );
  if (!rowsFit || f.rows.length > COLS * 4) return false;
  if (!isColor(g.current) || !isColor(g.next)) return false;
  if (![g.nextId, g.misses, g.combo, g.score].every(isCount)) return false;
  if (typeof g.over !== 'boolean') return false;
  return g.last === null || (isIds(g.last?.popped) && isIds(g.last?.dropped));
}

/** A finished run, as Stats lists it. */
export interface Run extends Settings {
  at: number; // when it ended (ms since 1970)
  score: number;
  seed: number; // which run it was, so one is never listed twice
}

/** How many finished runs Stats keeps. */
export const KEEP_RUNS = 20;

/** The list with a finished run added at the front, keeping the last KEEP_RUNS; the same list if
 * the run is already in it (or isn't over). */
export function record(runs: readonly Run[], g: Game, at: number): readonly Run[] {
  if (!g.over || runs.some((r) => r.seed === g.seed)) return runs;
  const run: Run = { score: g.score, colors: g.colors, shots: g.shots, seed: g.seed, at };
  return [run, ...runs].slice(0, KEEP_RUNS);
}

export const isRuns = (value: unknown): value is Run[] =>
  Array.isArray(value) &&
  value.length <= KEEP_RUNS &&
  value.every(
    (r: Partial<Run>) =>
      isCount(r?.score) && isSeed(r?.seed) && Number.isFinite(r?.at) && isSettings(r),
  );
