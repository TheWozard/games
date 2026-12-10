// Orbs: colored orbs hang from the top in hex-packed rows. Launch one from the bottom; it flies in
// a straight line, bounces off the side walls, and sticks where it first touches an orb or the top.
// Three or more of a color touching pop, and any orbs that no longer hang from the top fall. Every
// few shots that pop nothing, a new row pushes in from the top. The run ends when an orb hangs
// below the line near the launcher.
//
// Geometry, in units of one orb's width: COLS orbs across. Rows alternate wide (COLS orbs) and
// narrow (COLS - 1, set half an orb in), each ROW_H below the last. Which rows are wide is held
// by `parity`, since a row pushed in at the top moves every other row down one.
//
// Pure: no DOM. Randomness comes from a stream (seeded), whose state the game keeps.

/**
 * A run's two settings, picked separately: how many colors are in play (fewest is easiest), and
 * how many shots that pop nothing bring in a new row, any whole number from MIN_SHOTS to
 * MAX_SHOTS (most is easiest).
 */
export const COLOR_COUNTS = [4, 5, 6] as const;
export const MIN_SHOTS = 3;
export const MAX_SHOTS = 10;
export type Colors = (typeof COLOR_COUNTS)[number];
export interface Settings {
  colors: Colors;
  shots: number;
}
export const DEFAULT_SETTINGS: Settings = { colors: 4, shots: 8 };
export const isSettings = (value: unknown): value is Settings => {
  const s = value as null | Partial<Settings>;
  return (
    COLOR_COUNTS.includes(s?.colors as Colors) &&
    Number.isInteger(s?.shots) &&
    s!.shots! >= MIN_SHOTS &&
    s!.shots! <= MAX_SHOTS
  );
};
/** The settings as the header's subtitle shows them, in Customize's order. */
export const describe = ({ colors, shots }: Settings) => `${colors} colors · ${shots} shots`;

export const COLS = 8;
export const ROW_H = Math.sqrt(3) / 2;
/** Rows an orb may hang in; one in the row below ends the run. */
export const LIMIT = 12;
/** The line orbs mustn't hang below (the bottom of the last row allowed). */
export const DEADLINE = 0.5 + (LIMIT - 1) * ROW_H + 0.5;
/** Where shots start: centered, a little below the line. */
export const LAUNCHER = { x: COLS / 2, y: DEADLINE + 1.1 } as const;
/** The board's height, in the same units: the rows, then the launcher's space. */
export const HEIGHT = LAUNCHER.y + 1;
/** How close a flying orb's center may come to a hanging one's before it sticks (a bit under a
 * whole orb, so a shot can slip through a gap a little narrower than itself). */
const TOUCH = 0.82;
/** The steepest a shot may lean, in radians from the horizontal. */
export const MIN_ANGLE = 0.12;

export interface Orb {
  color: number;
  id: number; // each orb's own, so it can move and vanish as itself
}
export type Row = (null | Orb)[];

export interface Field {
  parity: number; // 0 or 1: row r is wide when (r + parity) is even
  rows: Row[]; // top first; no empty rows at the end
}

export interface Cell {
  c: number;
  r: number;
}
export interface Point {
  x: number;
  y: number;
}

export const isWide = (f: Field, r: number) => (r + f.parity) % 2 === 0;
export const widthOf = (f: Field, r: number) => (isWide(f, r) ? COLS : COLS - 1);
export const centerOf = (f: Field, { r, c }: Cell): Point => ({
  x: (isWide(f, r) ? 0.5 : 1) + c,
  y: 0.5 + r * ROW_H,
});
const at = (f: Field, { r, c }: Cell) => f.rows[r]?.[c] ?? null;

/** The cells touching a cell (those on the board; some may be empty). */
export function neighbors(f: Field, { r, c }: Cell): Cell[] {
  const out: Cell[] = [];
  const add = (rr: number, cc: number) => {
    if (rr >= 0 && cc >= 0 && cc < widthOf(f, rr)) out.push({ r: rr, c: cc });
  };
  add(r, c - 1);
  add(r, c + 1);
  // A wide row's orb sits between a narrow row's c - 1 and c; a narrow row's between c and c + 1.
  const [a, b] = isWide(f, r) ? [c - 1, c] : [c, c + 1];
  for (const rr of [r - 1, r + 1]) {
    add(rr, a);
    add(rr, b);
  }
  return out;
}

/** Every orb, with its cell. */
export function orbsOf(f: Field): (Cell & { orb: Orb })[] {
  return f.rows.flatMap((row, r) => row.flatMap((orb, c) => (orb ? [{ r, c, orb }] : [])));
}

// ---- Randomness ----

/** A stream of numbers in [0, 1) that carries on from a saved state (mulberry32, as seeded()). */
export function stream(state: number) {
  let a = state >>> 0;
  return {
    next(): number {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    },
    get state() {
      return a;
    },
  };
}
export type Stream = ReturnType<typeof stream>;

const pick = <T>(items: readonly T[], random: Stream): T =>
  items[Math.floor(random.next() * items.length)];

/** The colors still on the board (all of them, 0 to colors - 1, if it's empty). */
export function colorsLeft(f: Field, colors: number): number[] {
  const on = new Set(orbsOf(f).map(({ orb }) => orb.color));
  const all = [...Array(colors).keys()];
  return on.size ? all.filter((k) => on.has(k)) : all;
}

/** A color for the launcher: one still on the board, so every orb can be used. */
export const launchColor = (f: Field, colors: number, random: Stream) =>
  pick(colorsLeft(f, colors), random);

// ---- Rows ----

/**
 * A new full row pushed in at the top, every other row moving down one. `nextId` is the first id
 * to give out; the new ids are nextId to nextId + its width - 1.
 */
export function pushRow(f: Field, colors: number, random: Stream, nextId: number): Field {
  const parity = 1 - f.parity;
  const width = (0 + parity) % 2 === 0 ? COLS : COLS - 1;
  const row: Row = Array.from({ length: width }, (_, k) => ({
    color: Math.floor(random.next() * colors),
    id: nextId + k,
  }));
  return { parity, rows: [row, ...f.rows] };
}

/** Whether an orb hangs below the line: the run is over. */
export const isOver = (f: Field) => f.rows.length > LIMIT;

/** Drops empty rows from the end. */
function trim(rows: Row[]): Row[] {
  let n = rows.length;
  while (n > 0 && rows[n - 1].every((o) => o === null)) n--;
  return rows.slice(0, n);
}

// ---- Shots ----

/** The direction a shot from the launcher toward a point takes, or null if it isn't above it. */
export function aimAt(p: Point): null | number {
  if (p.y > LAUNCHER.y - 0.3) return null;
  return clampAngle(Math.atan2(LAUNCHER.y - p.y, p.x - LAUNCHER.x));
}
export const clampAngle = (a: number) => Math.min(Math.PI - MIN_ANGLE, Math.max(MIN_ANGLE, a));

/** Where a shot flies: its path (from the launcher, through each bounce, to where it first
 * touches an orb or the top) and the cell it then settles in. `angle` is in radians from the
 * rightward horizontal, upward. */
export function trace(f: Field, angle: number): { cell: Cell; path: Point[] } {
  const a = clampAngle(angle);
  let dx = Math.cos(a);
  const dy = -Math.sin(a);
  let { x, y } = LAUNCHER;
  const path: Point[] = [{ x, y }];
  const orbs = orbsOf(f).map((o) => centerOf(f, o));
  const STEP = 0.04;
  const left = 0.5;
  const right = COLS - 0.5;
  for (let i = 0; i < 4000; i++) {
    x += dx * STEP;
    y += dy * STEP;
    if (x < left || x > right) {
      // Back to the wall along the way it came, then on the other way.
      const wall = x < left ? left : right;
      const back = (x - wall) / dx;
      path.push({ x: wall, y: y - dy * back });
      x = 2 * wall - x;
      dx = -dx;
    }
    if (y <= 0.5) break;
    if (orbs.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < TOUCH * TOUCH)) break;
  }
  const cell = snap(f, { x, y });
  path.push({ x, y });
  return { cell, path };
}

/** The empty cell nearest a point that an orb could hang in: in the top row, or touching an orb. */
function snap(f: Field, p: Point): Cell {
  let best: Cell = { r: 0, c: 0 };
  let bestD = Infinity;
  for (let r = 0; r <= Math.min(f.rows.length, LIMIT); r++) {
    for (let c = 0; c < widthOf(f, r); c++) {
      const cell = { r, c };
      if (at(f, cell)) continue;
      if (r > 0 && !neighbors(f, cell).some((n) => at(f, n))) continue;
      const q = centerOf(f, cell);
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
  }
  return best;
}

/** What a shot did: the orbs it popped (with where they were) and the ones that fell. */
export interface Landing {
  dropped: (Cell & { orb: Orb })[];
  field: Field;
  popped: (Cell & { orb: Orb })[];
}

/** Puts an orb in a cell, then pops its group if it's three or more, and drops any orbs that no
 * longer hang from the top. */
export function land(f: Field, cell: Cell, orb: Orb): Landing {
  const rows = f.rows.map((row) => row.slice());
  while (rows.length <= cell.r) rows.push(Array<null | Orb>(widthOf(f, rows.length)).fill(null));
  rows[cell.r][cell.c] = orb;
  const placed: Field = { ...f, rows };
  const key = ({ r, c }: Cell) => r * COLS + c;

  // Its group: the orbs of its color it touches, and those they touch.
  const group = new Map<number, Cell>([[key(cell), cell]]);
  const todo = [cell];
  while (todo.length) {
    for (const n of neighbors(placed, todo.pop()!)) {
      if (at(placed, n)?.color === orb.color && !group.has(key(n))) {
        group.set(key(n), n);
        todo.push(n);
      }
    }
  }
  if (group.size < 3) return { field: { ...placed, rows: trim(rows) }, popped: [], dropped: [] };
  const popped = [...group.values()].map((g) => ({ ...g, orb: at(placed, g)! }));
  for (const g of group.values()) rows[g.r][g.c] = null;

  // What still hangs: everything joined to the top row.
  const held = new Set<number>();
  const stack = (rows[0] ?? []).flatMap((o, c) => (o ? [{ r: 0, c }] : []));
  stack.forEach((s) => held.add(key(s)));
  while (stack.length) {
    for (const n of neighbors(placed, stack.pop()!)) {
      if (at({ ...placed, rows }, n) && !held.has(key(n))) {
        held.add(key(n));
        stack.push(n);
      }
    }
  }
  const dropped = orbsOf({ ...placed, rows }).filter((o) => !held.has(key(o)));
  for (const d of dropped) rows[d.r][d.c] = null;
  return { field: { ...placed, rows: trim(rows) }, popped, dropped };
}
