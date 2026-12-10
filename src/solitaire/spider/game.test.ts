import { describe, expect, it } from 'vitest';
import { dealt, isGame, newGame, reducer, replayOf } from './game';
import { bestTarget, COLUMNS, runStart, type Source } from './logic';

describe('dealing', () => {
  it('deals the same cards from the same seed, and the save needs one', () => {
    const g = newGame('easy');
    expect(dealt(replayOf(g)).table).toEqual(g.table);
    expect(newGame('easy', g.seed + 1).table).not.toEqual(g.table);
    expect(isGame({ ...g, seed: undefined })).toBe(false);
  });
});

describe('reducer', () => {
  it('deals from the stock, taps, undoes, and returns the same game when nothing changes', () => {
    let g = newGame('medium');
    const before = g.table;
    g = reducer(g, { type: 'deal' });
    expect(g.table.stock).toHaveLength(40);
    expect(g.history).toHaveLength(1);
    g = reducer(g, { type: 'undo' });
    expect(g.table).toBe(before);
    expect(reducer(g, { type: 'undo' })).toBe(g);
    // A tap with nowhere to go, or a drag that isn't allowed, changes nothing.
    for (let col = 0; col < COLUMNS; col++) {
      const s: Source = { col, index: runStart(g.table, col) };
      if (bestTarget(g.table, s) === null) expect(reducer(g, { type: 'tap', source: s })).toBe(g);
    }
    expect(reducer(g, { type: 'move', source: { col: 0, index: 0 }, to: 0 })).toBe(g);
  });

  it('round-trips through JSON, and rejects other shapes', () => {
    const g = reducer(newGame('easy'), { type: 'deal' });
    expect(isGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    expect(isGame({ ...g, difficulty: 'hard' })).toBe(false); // the table plays one suit
    expect(isGame({ ...g, table: { ...g.table, stock: g.table.stock.slice(1) } })).toBe(false);
    expect(isGame({ ...g, table: { ...g.table, columns: g.table.columns.slice(1) } })).toBe(false);
    expect(isGame(null)).toBe(false);
  });

  it('is won once all eight runs are out, then ignores moves', () => {
    const g = newGame('easy');
    const won = { ...g, done: true };
    expect(reducer(won, { type: 'deal' })).toBe(won);
    expect(reducer(won, { type: 'undo' })).toBe(won);
  });
});
