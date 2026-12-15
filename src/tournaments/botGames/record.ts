// Reproduces a recorded bot game: replays its move list through the app's engine
// and re-derives the result, so a stored result can be verified against the moves
// that produced it. Pure — no engine, no storage.
import { createInitialState, executeMove } from '../../chess/logic';
import type { GameState } from '../../chess/types';
import { detectTerminal } from '../../chess/terminal';
import type { BotGameRecord } from '../types';
import type { ReplayOutcome } from './types';
import { isLegalMove, parseUciMove, resultFromTerminal } from './rules';

export function replayBotGame(record: BotGameRecord): ReplayOutcome {
  let state: GameState = createInitialState();
  const states: GameState[] = [state];

  for (let i = 0; i < record.moves.length; i++) {
    const move = parseUciMove(record.moves[i]);
    if (!move) return { result: record.result, matches: false, error: `move ${i + 1}: unparseable "${record.moves[i]}"` };
    if (!isLegalMove(state, move)) return { result: record.result, matches: false, error: `move ${i + 1}: illegal "${record.moves[i]}"` };
    state = executeMove(state, move.from, move.to, move.promo);
    states.push(state);
  }

  const terminal = detectTerminal(states);
  const result = resultFromTerminal(terminal);
  return { result, matches: result === record.result };
}
