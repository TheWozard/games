import { describe, expect, it } from 'vitest';
import { seeded } from '../../shared/seed';
import {
  bestTarget,
  canDeal,
  canMove,
  deal,
  dealRow,
  DIFFICULTIES,
  faceOf,
  isWon,
  lifted,
  move,
  runStart,
  solve,
  winnableDeal,
  type Card,
  type Suits,
  type Table,
} from './logic';

// Cards by copy and rank: copy 0–7 (its suit depends on how many are in play), rank 1–13.
const c = (copy: number, rank: number): Card => copy * 13 + rank - 1;
/** A run of one copy from rank `hi` down to `lo`. */
const run = (copy: number, hi: number, lo: number) =>
  Array.from({ length: hi - lo + 1 }, (_, k) => c(copy, hi - k));

/** A table with only the columns given (face up, nothing down), empty stock: for move rules. */
function table(columns: Card[][], suits: Suits = 4, stock: Card[] = []): Table {
  return {
    columns: [...columns, ...Array<Card[]>(10 - columns.length).fill([])].map((up) => ({
      down: [],
      up,
    })),
    out: [],
    stock,
    suits,
  };
}

describe('deal', () => {
  it('deals 54 cards into ten columns of 6 and 5, the last face up, and 50 to the stock', () => {
    const t = deal(2);
    expect(t.columns.map((col) => col.down.length + col.up.length)).toEqual([
      6, 6, 6, 6, 5, 5, 5, 5, 5, 5,
    ]);
    expect(t.columns.every((col) => col.up.length === 1)).toBe(true);
    expect(t.stock).toHaveLength(50);
    const all = [...t.stock, ...t.columns.flatMap((col) => [...col.down, ...col.up])];
    expect(new Set(all).size).toBe(104);
  });

  it('plays one suit, two or four, each a whole number of times', () => {
    for (const suits of [1, 2, 4] as Suits[]) {
      const faces = Array.from({ length: 104 }, (_, k) => faceOf(k, suits));
      const kinds = new Set(faces.map((f) => Math.floor(f / 13)));
      expect(kinds.size).toBe(suits);
      for (const f of new Set(faces)) expect(faces.filter((x) => x === f)).toHaveLength(8 / suits);
    }
    expect(faceOf(c(1, 12), 2)).toBe(13 + 11); // the second copy is hearts with two suits
  });

  for (const [difficulty, { suits }] of Object.entries(DIFFICULTIES)) {
    it(`deals ${difficulty} games that the solver's own moves win`, () => {
      const random = seeded(suits);
      for (let k = 0; k < (suits === 4 ? 1 : 3); k++) {
        const start = winnableDeal(suits, random);
        const moves = solve(start)!;
        expect(moves).not.toBeNull();
        // Replay the solution under the game's own rules: every move legal, ending in a win.
        let t = start;
        for (const m of moves) {
          if (m === 'deal') {
            expect(canDeal(t)).toBe(true);
            t = dealRow(t);
          } else {
            expect(canMove(t, m.s, m.to)).toBe(true);
            t = move(t, m.s, m.to);
          }
        }
        expect(isWon(t)).toBe(true);
      }
    }, 30000);
  }
});

describe('moves', () => {
  it('picks up only a run of one suit', () => {
    // Four suits: copy 0 is spades, copy 1 hearts.
    const t = table([[c(0, 9), c(1, 8), c(1, 7), c(1, 6)]]);
    expect(runStart(t, 0)).toBe(1);
    expect(lifted(t, { col: 0, index: 1 })).toEqual([c(1, 8), c(1, 7), c(1, 6)]);
    expect(lifted(t, { col: 0, index: 0 })).toBeNull();
    // One suit: the whole column is a run.
    expect(runStart(table([[c(0, 9), c(1, 8), c(2, 7)]], 1), 0)).toBe(0);
  });

  it('goes onto any card a rank higher, or into an empty column', () => {
    const t = table([[c(0, 6)], [c(1, 7)], [c(2, 9)]]);
    expect(canMove(t, { col: 0, index: 0 }, 1)).toBe(true);
    expect(canMove(t, { col: 0, index: 0 }, 2)).toBe(false);
    expect(canMove(t, { col: 0, index: 0 }, 5)).toBe(true);
    expect(canMove(t, { col: 0, index: 0 }, 0)).toBe(false);
  });

  it('turns up the card under a run that moves', () => {
    const t = table([[c(0, 6)], [c(1, 7)]]);
    t.columns[0] = { down: [c(2, 3), c(3, 2)], up: [c(0, 6)] };
    const after = move(t, { col: 0, index: 0 }, 1);
    expect(after.columns[0]).toEqual({ down: [c(2, 3)], up: [c(3, 2)] });
    expect(t.columns[0].up).toEqual([c(0, 6)]); // the old table is untouched
  });

  it('sends a full run of one suit out, King to Ace', () => {
    const t = table([[c(4, 9), ...run(0, 13, 2)], [c(0, 1)]]);
    const after = move(t, { col: 1, index: 0 }, 0);
    expect(after.out).toEqual([run(0, 13, 1)]);
    expect(after.columns[0].up).toEqual([c(4, 9)]);
    // Two suits: copies 0, 2 and 4 are spades, 1 hearts. A run must be all one suit.
    const spades = table([[...run(0, 13, 7), ...run(2, 6, 2)], [c(4, 1)]], 2);
    expect(move(spades, { col: 1, index: 0 }, 0).out).toHaveLength(1);
    const mixed = table([[...run(0, 13, 7), ...run(1, 6, 2)], [c(1, 1)]], 2);
    expect(move(mixed, { col: 1, index: 0 }, 0).out).toEqual([]);
  });

  it('deals a card onto every column, only while none is empty', () => {
    const stock = Array.from({ length: 10 }, (_, k) => c(7, k + 1));
    const full = table(
      Array.from({ length: 10 }, (_, k) => [c(5, 13 - k)]),
      4,
      stock,
    );
    expect(canDeal(full)).toBe(true);
    const after = dealRow(full);
    expect(after.stock).toEqual([]);
    expect(after.columns.map((col) => col.up.at(-1))).toEqual(stock);
    expect(canDeal(after)).toBe(false); // the stock is empty
    expect(canDeal(table([[c(0, 1)]], 4, stock))).toBe(false); // columns are empty
  });

  it('taps to its own suit first, then any card, then an empty column', () => {
    // Copy 0 and 4 are both spades; copy 1 is hearts.
    const t = table([[c(0, 6)], [c(1, 7)], [c(4, 7)]]);
    expect(bestTarget(t, { col: 0, index: 0 })).toBe(2);
    expect(bestTarget(table([[c(0, 6)], [c(1, 7)]]), { col: 0, index: 0 })).toBe(1);
    const covering = table([[c(0, 6)], [c(1, 9)]]);
    covering.columns[1].down = [c(2, 2)];
    expect(bestTarget(covering, { col: 1, index: 0 })).toBe(2);
    // A whole column has nowhere new to go but another card.
    expect(bestTarget(table([[c(0, 6)], [c(1, 9)]]), { col: 0, index: 0 })).toBeNull();
  });
});
