// Spider: two decks (104 cards) in ten columns, most of them face down. Build down in any suit,
// but only a run all of one suit moves as a unit; a full run of one suit, King down to Ace, goes
// out by itself. The stock deals one more card onto every column, five times, and only while no
// column is empty. Clear all eight runs to win. Easy plays with one suit (eight sets of spades),
// Medium with two (spades and hearts), Hard with all four.
//
// Deals are random, and kept only if a solver finds a way to win, so every game can be won. Hard
// takes a few tries more than the others, so it's marked slow.

import type { Card as Face } from '../../shared/cards';
import { Heap } from '../../shared/heap';

export const DIFFICULTIES = {
  easy: { label: 'Easy', suits: 1 },
  medium: { label: 'Medium', suits: 2 },
  hard: { label: 'Hard', suits: 4 },
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;
export const isDifficulty = (value: unknown): value is Difficulty =>
  typeof value === 'string' && Object.hasOwn(DIFFICULTIES, value);

export type Suits = 1 | 2 | 4;
export const COLUMNS = 10;
const CARDS = 104;
const RUNS = CARDS / 13;

/**
 * A card is a number 0–103, each one different (so cards can glide between places): rank
 * card % 13 + 1, and copy floor(card / 13), whose suit depends on how many suits are in play.
 */
export type Card = number;

export interface Column {
  down: Card[]; // face down, bottom first
  up: Card[]; // face up, bottom first
}

export interface Table {
  columns: Column[];
  /** Runs gone out, in the order they went: each King first, down to its Ace. */
  out: Card[][];
  stock: Card[]; // dealt from the end, a card per column
  suits: Suits;
}

/** Where cards are picked up: column `col`, from its `index`th face-up card to the end. */
export interface Source {
  col: number;
  index: number;
}

type Random = () => number;

export const rankOf = (c: Card) => (c % 13) + 1;
/** The suit as the shared cards number them (♠ ♥ ♦ ♣): spades alone, then hearts, then the rest. */
export const suitOf = (c: Card, suits: Suits) => Math.floor(c / 13) % suits;
/** The card's face, as the shared cards (CardFace, cardName) draw and name it. */
export const faceOf = (c: Card, suits: Suits): Face => suitOf(c, suits) * 13 + (c % 13);

/** Whether card b goes on card a as part of a run: one rank lower, the same suit. */
const follows = (a: Card, b: Card, suits: Suits) =>
  rankOf(b) === rankOf(a) - 1 && suitOf(a, suits) === suitOf(b, suits);

/** Two decks in random order. */
function shuffled(random: Random): Card[] {
  const deck = [...Array(CARDS).keys()];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Lays out two decks, first card first: six cards in each of the first four columns, five in the
 * rest, the last of each face up; the other 50 are the stock. */
export function dealDeck(deck: readonly Card[], suits: Suits): Table {
  const columns: Column[] = [];
  let k = 0;
  for (let col = 0; col < COLUMNS; col++) {
    const n = col < 4 ? 6 : 5;
    const cards = deck.slice(k, k + n);
    k += n;
    columns.push({ down: cards.slice(0, -1), up: cards.slice(-1) });
  }
  return { columns, out: [], stock: deck.slice(k), suits };
}

export const deal = (suits: Suits, random: Random = Math.random): Table =>
  dealDeck(shuffled(random), suits);

export const isWon = (t: Table) => t.out.length === RUNS;

/** Where the run at the end of a column starts (an index into its face-up cards). */
export function runStart(t: Table, col: number): number {
  const up = t.columns[col].up;
  let i = up.length - 1;
  while (i > 0 && follows(up[i - 1], up[i], t.suits)) i--;
  return Math.max(0, i);
}

/** The cards a source picks up, if it's a run of one suit to the end of its column. */
export function lifted(t: Table, s: Source): Card[] | null {
  const up = t.columns[s.col]?.up;
  if (!up || s.index < 0 || s.index >= up.length || s.index < runStart(t, s.col)) return null;
  return up.slice(s.index);
}

const isEmpty = (c: Column) => c.up.length === 0 && c.down.length === 0;

/** Whether those cards can go onto column `to`: an empty one, or one ending a rank higher. */
export function canMove(t: Table, s: Source, to: number): boolean {
  const cards = lifted(t, s);
  if (!cards || to === s.col || !t.columns[to]) return false;
  const onto = t.columns[to];
  if (isEmpty(onto)) return true;
  return rankOf(onto.up.at(-1)!) === rankOf(cards[0]) + 1;
}

/** Turns up a column's top card if none is face up, and sends out a full run at its end. */
function settle(t: Table, col: number): void {
  const c = t.columns[col];
  if (c.up.length >= 13) {
    const start = c.up.length - 13;
    let full = rankOf(c.up[start]) === 13;
    for (let i = start + 1; full && i < c.up.length; i++)
      full = follows(c.up[i - 1], c.up[i], t.suits);
    if (full) {
      t.out = [...t.out, c.up.slice(start)];
      c.up = c.up.slice(0, start);
    }
  }
  if (c.up.length === 0 && c.down.length) {
    c.up = c.down.slice(-1);
    c.down = c.down.slice(0, -1);
  }
}

const copyColumns = (t: Table) => t.columns.map((c) => ({ down: c.down, up: c.up }));

/** Moves the cards (assumed allowed: canMove). */
export function move(t: Table, s: Source, to: number): Table {
  const columns = copyColumns(t);
  const cards = columns[s.col].up.slice(s.index);
  columns[s.col].up = columns[s.col].up.slice(0, s.index);
  columns[to].up = [...columns[to].up, ...cards];
  const next = { ...t, columns };
  settle(next, s.col);
  settle(next, to);
  return next;
}

/** Whether the stock can deal: it has cards left, and no column is empty. */
export const canDeal = (t: Table) => t.stock.length > 0 && t.columns.every((c) => !isEmpty(c));

/** Deals a card face up onto every column (assumed allowed: canDeal). */
export function dealRow(t: Table): Table {
  const columns = copyColumns(t);
  const row = t.stock.slice(-COLUMNS);
  columns.forEach((c, k) => (c.up = [...c.up, row[k]]));
  const next = { ...t, columns, stock: t.stock.slice(0, -COLUMNS) };
  for (let col = 0; col < COLUMNS; col++) settle(next, col);
  return next;
}

/**
 * Where a tap sends the run from `s`: onto a card of its own suit if there is one, then onto any
 * card a rank higher, then into an empty column (unless that changes nothing). Null if nowhere.
 */
export function bestTarget(t: Table, s: Source): null | number {
  const cards = lifted(t, s);
  if (!cards) return null;
  const head = cards[0];
  let other: null | number = null;
  let empty: null | number = null;
  for (let k = 1; k < COLUMNS; k++) {
    const to = (s.col + k) % COLUMNS;
    if (!canMove(t, s, to)) continue;
    const onto = t.columns[to];
    if (isEmpty(onto)) {
      empty ??= to;
    } else if (suitOf(onto.up.at(-1)!, t.suits) === suitOf(head, t.suits)) {
      return to;
    } else {
      other ??= to;
    }
  }
  const whole = s.index === 0 && t.columns[s.col].down.length === 0;
  return other ?? (whole ? null : empty);
}

// ---- Solver ----

/** A move for the solver: a run onto a column, or a deal from the stock. */
export type Move = 'deal' | { s: Source; to: number };

/**
 * Positions the solver looks at, in all. Easy and Medium deals are nearly all won within this, in
 * a few tens of milliseconds on a laptop; about half of Hard ones, in under a fifth of a second.
 */
const SOLVE_BUDGET: Record<Suits, number> = { 1: 8000, 2: 10000, 4: 40000 };
/** Positions carried over each deal. */
const BEAM = 6;

/**
 * A way to win from this table, looking at up to `budget` positions; null if none is found. It
 * knows the face-down cards and the stock, as a player never would, and plays as one might: between
 * deals it searches the moves best first (see score), and when its share of the budget is spent,
 * deals from the few best positions it found that allow a deal, and carries on from those.
 */
export function solve(start: Table, budget = SOLVE_BUDGET[start.suits]): Move[] | null {
  // Which of two identical cards sits where doesn't matter, so the key uses their faces.
  const key = (t: Table) =>
    t.columns
      .map((c) => `${c.down.length}:${c.up.map((x) => faceOf(x, t.suits)).join('.')}`)
      .join('|');
  interface Node {
    move: Move | null;
    parent: Node | null;
    t: Table;
  }
  const path = (n: Node) => {
    const out: Move[] = [];
    for (let at: Node | null = n; at?.move; at = at.parent) out.push(at.move);
    return out.reverse();
  };
  if (isWon(start)) return [];
  const phases = start.stock.length / COLUMNS + 1;
  let beam: Node[] = [{ t: start, parent: null, move: null }];
  for (let phase = 0; phase < phases; phase++) {
    const seen = new Set<string>();
    const open = new Heap<Node>();
    const dealable: [number, Node][] = [];
    const visit = (node: Node) => {
      const k = key(node.t);
      if (seen.has(k)) return;
      seen.add(k);
      const p = score(node.t);
      open.push(node, p);
      if (canDeal(node.t)) dealable.push([p, node]);
    };
    beam.forEach(visit);
    while (open.size && seen.size < budget / phases) {
      const n = open.pop()!;
      for (const m of candidates(n.t)) {
        const child = { t: move(n.t, m.s, m.to), parent: n, move: m };
        if (isWon(child.t)) return path(child);
        visit(child);
      }
    }
    dealable.sort((a, b) => a[0] - b[0]);
    beam = dealable
      .slice(0, BEAM)
      .map(([, n]) => ({ t: dealRow(n.t), parent: n, move: 'deal' as const }));
    const won = beam.find((n) => isWon(n.t));
    if (won) return path(won);
    if (!beam.length) return null;
  }
  return null;
}

export const solvable = (start: Table, budget?: number) => solve(start, budget) !== null;

/**
 * How far a position seems from a win (lower is better): runs still to go out, cards face down,
 * and breaks in the face-up cards, where a card isn't the next of its suit on the one above (less
 * for one that's at least a rank lower); empty columns help.
 */
function score(t: Table): number {
  let down = 0;
  let soft = 0;
  let hard = 0;
  let empty = 0;
  for (const c of t.columns) {
    down += c.down.length;
    if (isEmpty(c)) empty++;
    for (let i = 1; i < c.up.length; i++) {
      if (follows(c.up[i - 1], c.up[i], t.suits)) continue;
      if (rankOf(c.up[i]) === rankOf(c.up[i - 1]) - 1) soft++;
      else hard++;
    }
  }
  return (RUNS - t.out.length) * 40 + down * 6 + soft * 3 + hard * 5 - empty * 8;
}

/** The moves worth trying from a table (deals aside), the likeliest first. */
function candidates(t: Table): { s: Source; to: number }[] {
  const scored: [number, { s: Source; to: number }][] = [];
  let firstEmpty = -1;
  for (let col = 0; col < COLUMNS; col++) if (isEmpty(t.columns[col])) firstEmpty = col;
  for (let from = 0; from < COLUMNS; from++) {
    const c = t.columns[from];
    if (!c.up.length) continue;
    const start = runStart(t, from);
    for (let index = start; index < c.up.length; index++) {
      const head = c.up[index];
      const below = index > 0 ? c.up[index - 1] : undefined;
      // Already on the next card of its own suit: moving it only breaks a run.
      if (below !== undefined && follows(below, head, t.suits)) continue;
      const reveals = index === 0 && c.down.length > 0;
      const s = { col: from, index };
      for (let to = 0; to < COLUMNS; to++) {
        if (to === from || isEmpty(t.columns[to])) continue;
        const top = t.columns[to].up.at(-1)!;
        if (rankOf(top) !== rankOf(head) + 1) continue;
        const inSuit = suitOf(top, t.suits) === suitOf(head, t.suits);
        // Off a card a rank higher onto another, of no better suit: only worth it to turn a card.
        const sameRankBelow = below !== undefined && rankOf(below) === rankOf(head) + 1;
        if (sameRankBelow && !inSuit && !reveals) continue;
        scored.push([(inSuit ? 0 : 2) + (reveals ? 0 : 1), { s, to }]);
      }
      // Into an empty column, unless it's a whole column already: the whole run first.
      if (firstEmpty !== -1 && !(index === 0 && c.down.length === 0))
        scored.push([
          reveals ? 1
          : index === start ? 4
          : 5,
          { s, to: firstEmpty },
        ]);
    }
  }
  scored.sort((a, b) => a[0] - b[0]);
  return scored.map(([, m]) => m);
}

/**
 * A random deal the solver can win. Nearly every Easy or Medium deal it tries is, and about half
 * of Hard ones, so this rarely takes more than a few tries.
 */
export function winnableDeal(suits: Suits, random: Random = Math.random): Table {
  for (;;) {
    const t = deal(suits, random);
    if (solvable(t)) return t;
  }
}
