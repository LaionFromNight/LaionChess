// Game replay (LC-75): turn a parsed PGN game into the position sequence and
// the per-ply data the review needs. Pure — the eval function is injected (the
// view supplies the engine), so replay + classification are testable without a
// browser, an engine, or storage. Main line only; variation branches are not
// replayed (the review walks the game as played).

import type { GameState, Position } from '../chess/types';
import { createInitialState, executeMove } from '../chess/logic';
import { parseFen, toFen } from '../chess/fen';
import { resolveSan } from '../chess/san';
import type { PgnGame } from '../chess/pgn';
import { classifyGame, summarize, type RawReviewedPly, type ReviewedPly, type ReviewSummary } from './reviewAnalysis';

export interface ReplayPly {
  ply: number;
  san: string;
  color: 'w' | 'b';
  /** Squares the move was played between (LC-85 last-move highlight). */
  from: Position;
  to: Position;
}

export interface ReplayResult {
  /** [start position, after move 1, …]; stops growing at the first bad SAN. */
  states: GameState[];
  plies: ReplayPly[];
  result: string;
  startFen: string | null;
  /** 'invalid-move' when a SAN could not be resolved against the position. */
  error: 'invalid-move' | null;
}

/** Start position from the PGN (SetUp/FEN tags), else the standard initial position. */
export function startPosition(game: PgnGame): GameState {
  if (game.tags.SetUp === '1' && game.tags.FEN) {
    return parseFen(game.tags.FEN) ?? createInitialState();
  }
  return createInitialState();
}

/** Replay the main line: the position sequence + one entry per played ply. */
export function replayGame(game: PgnGame): ReplayResult {
  const start = startPosition(game);
  const states: GameState[] = [start];
  const plies: ReplayPly[] = [];
  let cur = start;
  for (const m of game.moves) {
    const resolved = resolveSan(cur, m.san);
    if (!resolved) {
      return { states, plies, result: game.result, startFen: game.tags.FEN ?? null, error: 'invalid-move' };
    }
    const color: 'w' | 'b' = cur.currentTurn === 'white' ? 'w' : 'b';
    cur = executeMove(cur, resolved.from, resolved.to, resolved.promotionPiece);
    states.push(cur);
    plies.push({ ply: plies.length, san: m.san, color, from: resolved.from, to: resolved.to });
  }
  return { states, plies, result: game.result, startFen: game.tags.FEN ?? null, error: null };
}

/**
 * Eval source: one White-relative-centipawn eval per fen (null = unavailable).
 * Takes the whole batch so an engine worker can run the searches sequentially.
 */
export type EvalBatchFn = (fens: string[]) => Promise<Array<number | null>>;

/** Full review pipeline: replay → injected evals → classification → summary. */
export async function analyseGame(
  game: PgnGame, evalBatch: EvalBatchFn,
): Promise<{ reviewed: ReviewedPly[]; summary: ReviewSummary; states: GameState[]; result: string } | null> {
  const r = replayGame(game);
  if (r.error) return null;
  const evals = await evalBatch(r.states.map((s) => toFen(s)));
  const raw: RawReviewedPly[] = r.plies.map((p, i) => ({
    ply: p.ply, san: p.san, color: p.color,
    from: p.from, to: p.to,
    evalBefore: evals[i] ?? null, evalAfter: evals[i + 1] ?? null,
  }));
  const reviewed = classifyGame(raw);
  return { reviewed, summary: summarize(reviewed), states: r.states, result: r.result };
}