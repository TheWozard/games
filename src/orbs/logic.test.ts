import { describe, expect, it } from 'vitest';
import {
  aimAt,
  centerOf,
  COLS,
  isOver,
  land,
  LAUNCHER,
  LIMIT,
  MIN_ANGLE,
  neighbors,
  orbsOf,
  pushRow,
  stream,
  trace,
  widthOf,
  type Field,
  type Row,
} from './logic';

/** A field from rows of color digits ('.' empty), top first; row 0 wide. */
function field(...lines: string[]): Field {
  let id = 0;
  return {
    parity: 0,
    rows: lines.map((line): Row =>
      [...line].map((ch) => (ch === '.' ? null : { color: Number(ch), id: id++ })),
    ),
  };
}
const colors = (f: Field) => f.rows.map((row) => row.map((o) => (o ? o.color : '.')).join(''));
const UP = Math.PI / 2;

describe('geometry', () => {
  it('alternates wide and narrow rows, and finds six neighbors inside', () => {
    const f = field();
    expect([0, 1, 2].map((r) => widthOf(f, r))).toEqual([COLS, COLS - 1, COLS]);
    expect(centerOf(f, { r: 1, c: 0 }).x).toBe(1);
    // A wide row's cell touches the narrow rows' c - 1 and c; a narrow row's, c and c + 1.
    expect(neighbors(f, { r: 2, c: 3 })).toEqual([
      { r: 2, c: 2 },
      { r: 2, c: 4 },
      { r: 1, c: 2 },
      { r: 1, c: 3 },
      { r: 3, c: 2 },
      { r: 3, c: 3 },
    ]);
    expect(neighbors(f, { r: 1, c: 0 })).toContainEqual({ r: 0, c: 1 });
    expect(neighbors(f, { r: 0, c: 0 })).toHaveLength(2); // a corner
    // Each is the other's neighbor, one orb's width apart.
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < widthOf(f, r); c++)
        for (const n of neighbors(f, { r, c })) {
          expect(neighbors(f, n)).toContainEqual({ r, c });
          const [a, b] = [centerOf(f, { r, c }), centerOf(f, n)];
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(1);
        }
  });

  it('pushes a row in at the top, keeping every other row as it was', () => {
    const f = field('01230123', '0123012');
    const random = stream(5);
    const g = pushRow(f, 4, random, 100);
    expect(g.rows).toHaveLength(3);
    expect(g.rows[0]).toHaveLength(COLS - 1); // the old top row was wide, so the new one is narrow
    expect(g.rows[0].map((o) => o!.id)).toEqual([100, 101, 102, 103, 104, 105, 106]);
    expect(g.rows.slice(1)).toEqual(f.rows);
    expect(widthOf(g, 1)).toBe(COLS);
  });
});

describe('shots', () => {
  it('aims only upward, never flatter than the steepest allowed', () => {
    expect(aimAt({ x: LAUNCHER.x, y: 0 })).toBeCloseTo(UP);
    expect(aimAt({ x: LAUNCHER.x, y: LAUNCHER.y + 1 })).toBeNull();
    expect(aimAt({ x: COLS * 9, y: LAUNCHER.y - 0.5 })).toBe(MIN_ANGLE);
  });

  it('flies straight up to the top of an empty board', () => {
    const { cell, path } = trace(field(), UP);
    expect(cell.r).toBe(0);
    expect([3, 4]).toContain(cell.c);
    expect(path).toHaveLength(2);
  });

  it('sticks under the orb it touches', () => {
    const f = field('........', '...0....');
    const { cell } = trace(f, UP);
    expect(cell.r).toBe(2);
    expect(neighbors(f, cell)).toContainEqual({ r: 1, c: 3 });
  });

  it('bounces off a side wall', () => {
    const { path, cell } = trace(field(), MIN_ANGLE + 0.3);
    expect(path.length).toBeGreaterThan(2);
    expect(path[1].x).toBeCloseTo(COLS - 0.5);
    expect(cell.r).toBe(0);
  });
});

describe('landing', () => {
  it('pops three of a color, and nothing fewer', () => {
    const f = field('00111111');
    const popped = land(f, { r: 1, c: 0 }, { color: 0, id: 50 });
    expect(popped.popped.map((o) => o.orb.id).sort((a, b) => a - b)).toEqual([0, 1, 50]);
    expect(colors(popped.field)).toEqual(['..111111']);
    const kept = land(f, { r: 1, c: 0 }, { color: 1, id: 50 });
    expect(kept.popped).toEqual([]);
    expect(colors(kept.field)).toEqual(['00111111', '1......']);
  });

  it('drops what no longer hangs from the top', () => {
    // Row 1's 2 hangs only from the 0s; row 2's 3 hangs from it.
    const f = field('00.11111', '.2.....', '.3......');
    const after = land(f, { r: 1, c: 0 }, { color: 0, id: 50 });
    expect(after.popped).toHaveLength(3);
    expect(after.dropped.map((o) => o.orb.color).sort((a, b) => a - b)).toEqual([2, 3]);
    expect(colors(after.field)).toEqual(['...11111']);
  });

  it('ends the run once an orb hangs below the line', () => {
    const rows: string[] = Array.from({ length: LIMIT }, (_, r) =>
      r % 2 ? '.......' : '........',
    );
    rows[0] = '01010101';
    const f = field(...rows);
    expect(isOver(f)).toBe(false);
    expect(isOver(land(f, { r: LIMIT, c: 0 }, { color: 3, id: 99 }).field)).toBe(true);
    expect(orbsOf(f)).toHaveLength(8);
  });
});
