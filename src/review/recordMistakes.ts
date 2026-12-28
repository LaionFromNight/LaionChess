import { loadBlunderEvents, replaceGameEvents, type BlunderEvent, type BlunderSeverity } from '../blunder';
import { toFen } from '../chess/fen';
import { moveNumberLabel } from '../chess/moveNumber';
import type { PlayedGame } from './playedGamesState';
import type { GameReview } from './replayGame';

/** A missed mate is worth 99 pawns to the engine; without a cap one of them would swamp the average. */
const MAX_DROP_CP = 1000;

const isMistake = (severity: string | null): severity is BlunderSeverity =>
  severity === 'blunder' || severity === 'mistake' || severity === 'inaccuracy';

/**
 * The user's own mistakes in a reviewed game, in move order. `bestMoves` maps a half-move to a better one.
 * What an earlier review found stays when this one could not analyse the move or has no better move yet.
 */
function mistakesOf(review: GameReview, game: PlayedGame, bestMoves: Record<number, string>, stored: Map<string, BlunderEvent>): BlunderEvent[] {
  const side = game.player === 'white' ? 'w' : 'b';
  return review.reviewed.filter((p) => p.color === side).flatMap((p) => {
    const id = `${game.date}-${p.ply}`;
    const before = stored.get(id);
    if (p.evalDropCp === null) return before ? [before] : [];
    if (!isMistake(p.severity)) return [];
    return [{
      id,
      gameId: game.date,
      moveNumber: moveNumberLabel(review.states[p.ply]),
      moveSan: p.san,
      bestMoveSan: bestMoves[p.ply] ?? before?.bestMoveSan,
      evalDropCp: Math.min(MAX_DROP_CP, Math.round(p.evalDropCp)),
      severity: p.severity,
      fen: toFen(review.states[p.ply]),
      player: game.player,
      createdAt: game.date,
    }];
  });
}

/** Put the mistakes of a reviewed game into the blunder tracker; repeating it does not add them twice. */
export function recordMistakes(review: GameReview, game: PlayedGame, bestMoves: Record<number, string> = {}): void {
  const stored = new Map(loadBlunderEvents().map((e) => [e.id, e]));
  replaceGameEvents(game.date, mistakesOf(review, game, bestMoves, stored));
}
