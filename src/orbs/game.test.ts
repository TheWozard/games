import { describe, expect, it } from 'vitest';
import {
  dealt,
  isGame,
  isRuns,
  KEEP_RUNS,
  newGame,
  pushed,
  record,
  reducer,
  replayOf,
  type Game,
} from './game';
import { colorsLeft, orbsOf } from './logic';

const EASY = { colors: 4, shots: 8 } as const;
const MEDIUM = { colors: 5, shots: 6 } as const;
const HARD = { colors: 6, shots: 4 } as const;

const UP = Math.PI / 2;

describe('a run', () => {
  it('starts the same from the same seed, with five rows and launcher colors on the board', () => {
    const g = newGame(MEDIUM);
    expect(dealt(replayOf(g))).toEqual(g);
    expect(g.field.rows).toHaveLength(5);
    expect(colorsLeft(g.field, 5)).toContain(g.current);
    expect(colorsLeft(g.field, 5)).toContain(g.next);
    expect(isGame(JSON.parse(JSON.stringify(g)))).toBe(true);
  });

  it('plays the same shots the same way', () => {
    const a = newGame(HARD, 42);
    const b = newGame(HARD, 42);
    const shots = [1.2, 1.9, 0.6, UP, 2.4];
    const play = (g: Game) => shots.reduce((x, angle) => reducer(x, { type: 'shoot', angle }), g);
    expect(play(a)).toEqual(play(b));
  });

  it('swaps the launcher and next colors', () => {
    let g = newGame(EASY, 7);
    while (g.current === g.next) g = newGame(EASY, g.seed + 1);
    const s = reducer(g, { type: 'swap' });
    expect([s.current, s.next]).toEqual([g.next, g.current]);
  });

  it('pushes a row in after enough shots that pop nothing, and ends with Next to follow', () => {
    expect.hasAssertions();
    for (let seed = 1; seed < 50; seed++) {
      let g = newGame(HARD, seed);
      const { shots } = HARD;
      let rows = g.field.rows.length;
      for (let k = 0; k < 200 && !g.over; k++) {
        const before = g;
        g = reducer(g, { type: 'shoot', angle: UP });
        if (!g.last?.popped.length && before.misses === shots - 1 && orbsOf(g.field).length) {
          expect(g.misses).toBe(0);
          expect(g.field.rows.length).toBeGreaterThanOrEqual(rows);
        }
        rows = g.field.rows.length;
        expect(g.score).toBeGreaterThanOrEqual(before.score);
      }
      if (g.over) {
        expect(reducer(g, { type: 'shoot', angle: UP })).toBe(g);
        expect(isGame(JSON.parse(JSON.stringify(g)))).toBe(true);
        return;
      }
    }
  });

  it('scores a pop, and more for the orbs it drops', () => {
    expect.hasAssertions();
    for (let seed = 1; seed < 500; seed++) {
      const g = newGame(EASY, seed);
      for (let a = 0.2; a < Math.PI - 0.2; a += 0.05) {
        const s = reducer(g, { type: 'shoot', angle: a });
        const popped = s.last!.popped.length;
        const dropped = s.last!.dropped.length;
        if (popped && dropped) {
          expect(s.score).toBe(popped * 10 + dropped * dropped * 10);
          expect(s.combo).toBe(1);
          return;
        }
      }
    }
  });

  it('rejects other shapes', () => {
    const g = pushed(newGame(EASY));
    expect(isGame(g)).toBe(true);
    expect(isGame({ ...g, current: 4 })).toBe(false); // four colors: 0 to 3
    expect(isGame({ ...g, shots: 7 })).toBe(true);
    expect(isGame({ ...g, shots: 11 })).toBe(false);
    expect(isGame({ ...g, shots: 5.5 })).toBe(false);
    expect(isGame({ ...g, seed: undefined })).toBe(false);
    expect(isGame({ ...g, field: { ...g.field, parity: 1 - g.field.parity } })).toBe(false);
    expect(isGame(null)).toBe(false);
  });

  it('records each finished run once, newest first, keeping the last 20', () => {
    const ended = (seed: number): Game => ({ ...newGame(MEDIUM, seed), over: true, score: seed });
    expect(record([], newGame(MEDIUM), 0)).toEqual([]); // not over yet
    let runs = record([], ended(1), 5);
    expect(runs).toEqual([{ score: 1, colors: 5, shots: 6, seed: 1, at: 5 }]);
    expect(record(runs, ended(1), 6)).toBe(runs); // already listed
    for (let seed = 2; seed <= 30; seed++) runs = record(runs, ended(seed), seed);
    expect(runs).toHaveLength(KEEP_RUNS);
    expect(runs.map((r) => r.seed)).toEqual([...Array(KEEP_RUNS).keys()].map((k) => 30 - k));
    expect(isRuns(JSON.parse(JSON.stringify(runs)))).toBe(true);
    expect(isRuns([{ ...runs[0], shots: 11 }])).toBe(false);
    expect(isRuns({})).toBe(false);
  });
});
