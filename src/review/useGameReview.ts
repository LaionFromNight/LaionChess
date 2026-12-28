import { useCallback, useEffect, useRef, useState } from 'react';
import { parsePgn } from '../chess/pgn';
import { toFen } from '../chess/fen';
import { evaluateFen } from './engineClient';
import { evaluateBatch, type EvalProgress } from './engineEvals';
import { replayGame, reviewReplay, type GameReview } from './replayGame';

export type ReviewError = 'no-game' | 'invalid-move';

interface GameReviewState {
  /** The game under review: all moves at once, evals as the engine finds them. */
  review: GameReview | null;
  error: ReviewError | null;
  /** Engine progress; null when nothing is being analysed. */
  progress: EvalProgress | null;
  /** True once every position of the current game has been through the engine. */
  done: boolean;
}

const EMPTY: GameReviewState = { review: null, error: null, progress: null, done: false };

/**
 * Review a game with Stockfish. The moves are available immediately and the
 * evals fill in while the player already steps through the game — a long game
 * takes minutes to analyse. Loading another game cancels the running analysis.
 */
export function useGameReview() {
  const [state, setState] = useState<GameReviewState>(EMPTY);
  const runRef = useRef(0);

  // Unmounting cancels a running analysis so it cannot set state afterwards.
  useEffect(() => () => { runRef.current += 1; }, []);

  const reset = useCallback(() => {
    runRef.current += 1;
    setState(EMPTY);
  }, []);

  const load = useCallback((pgn: string) => {
    const run = ++runRef.current;
    const game = parsePgn(pgn).games[0];
    if (!game || game.moves.length === 0) { setState({ ...EMPTY, error: 'no-game' }); return; }
    const replay = replayGame(game);
    if (replay.error) { setState({ ...EMPTY, error: replay.error }); return; }

    const fens = replay.states.map(s => toFen(s));
    setState({ review: reviewReplay(replay, []), error: null, progress: { done: 0, total: fens.length }, done: false });
    void evaluateBatch(fens, evaluateFen, {
      isCancelled: () => runRef.current !== run,
      onProgress: (progress, evals) => {
        if (runRef.current !== run) return;
        const done = progress.done === progress.total;
        setState({ review: reviewReplay(replay, evals), error: null, progress: done ? null : progress, done });
      },
    });
  }, []);

  return { ...state, load, reset };
}
