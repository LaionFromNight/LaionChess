// Time-control (chess clock) logic for engine games (LC-71). Pure — no UI, no
// engine, no storage — so it is testable without a browser. It models each side's
// remaining time, the increment added after a move, and flag fall (running out of
// time). A game view drives it: tick the side-to-move's clock as real time passes,
// add the increment after each move, and end the game when a clock flags. This is
// the clock half of a game's ending; src/chess/terminal.ts covers chess endings
// (checkmate/stalemate/material), and the game combines the two.
//
// Presets live here as data (ids are stable keys); their display labels are UI and
// belong in the locale, never as literals in a view.

export interface TimeControl {
  /** Stable id used as a key, e.g. "blitz-3+2". */
  id: string;
  /** Starting time for each side, in seconds. */
  baseSeconds: number;
  /** Seconds added to a side's clock after it moves. */
  incrementSeconds: number;
}

/** Standard presets (bullet / blitz / rapid). */
export const TIME_CONTROLS: TimeControl[] = [
  { id: 'bullet-1+0', baseSeconds: 60, incrementSeconds: 0 },
  { id: 'blitz-3+2', baseSeconds: 180, incrementSeconds: 2 },
  { id: 'rapid-5+0', baseSeconds: 300, incrementSeconds: 0 },
  { id: 'rapid-5+3', baseSeconds: 300, incrementSeconds: 3 },
];

export type Side = 'white' | 'black';

/** Remaining time per side, in milliseconds. */
export interface ClockState {
  whiteMs: number;
  blackMs: number;
}

/** Fresh clock: both sides start at the time control's base time. */
export function initialClock(tc: TimeControl): ClockState {
  const ms = tc.baseSeconds * 1000;
  return { whiteMs: ms, blackMs: ms };
}

/** Deduct elapsed time from the side to move (their clock runs on their turn). */
export function tick(clock: ClockState, side: Side, elapsedMs: number): ClockState {
  const remaining = side === 'white' ? clock.whiteMs : clock.blackMs;
  const ms = Math.max(0, remaining - elapsedMs);
  return side === 'white' ? { ...clock, whiteMs: ms } : { ...clock, blackMs: ms };
}

/** Add the increment to the side that just moved. */
export function applyIncrement(clock: ClockState, side: Side, tc: TimeControl): ClockState {
  const inc = tc.incrementSeconds * 1000;
  return side === 'white'
    ? { ...clock, whiteMs: clock.whiteMs + inc }
    : { ...clock, blackMs: clock.blackMs + inc };
}

/** A side has flagged (run out of time) when their clock reaches zero. */
export function isFlagged(clock: ClockState, side: Side): boolean {
  return (side === 'white' ? clock.whiteMs : clock.blackMs) <= 0;
}

/** The side that flagged, if any — that side loses on time. */
export function flaggedSide(clock: ClockState): Side | null {
  if (isFlagged(clock, 'white')) return 'white';
  if (isFlagged(clock, 'black')) return 'black';
  return null;
}

/** Whole seconds left for a side (for display), never negative. */
export function secondsLeft(clock: ClockState, side: Side): number {
  return Math.max(0, Math.ceil((side === 'white' ? clock.whiteMs : clock.blackMs) / 1000));
}