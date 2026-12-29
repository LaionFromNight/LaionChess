import { dayNumber } from '../calendar/dayNumber';
import type { Puzzle } from './types';

let pool: Puzzle[] = [];
let pending: Promise<Puzzle[]> | null = null;

async function fetchPool(): Promise<Puzzle[]> {
  const res = await fetch('courses/puzzles.json');
  if (!res.ok) throw new Error(`puzzles.json: HTTP ${res.status}`);
  const raw = await res.json() as Array<Omit<Puzzle, 'color'>>;
  if (raw.length === 0) throw new Error('puzzles.json has no puzzles');
  return raw.map(p => ({ ...p, color: p.fen.split(' ')[1] === 'w' ? 'white' : 'black' }));
}

/** The puzzle pool, fetched once. A failed fetch is not remembered, so the next call tries again. */
export async function loadPuzzles(): Promise<Puzzle[]> {
  if (pool.length > 0) return pool;
  pending ??= fetchPool().finally(() => { pending = null; });
  pool = await pending;
  return pool;
}

/** Everyone gets the same puzzle on the same calendar day. */
export function dailyPuzzle(puzzles: Puzzle[], now: Date = new Date()): Puzzle | null {
  return puzzles.length > 0 ? puzzles[dayNumber(now) % puzzles.length] : null;
}
