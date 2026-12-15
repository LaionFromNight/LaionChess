// Plays one complete bot-vs-bot game: asks Stockfish for a move on each side,
// applies it through the app's engine, and stops when the game reaches a terminal
// state (or the move cap / an engine failure). The move source is injected, so the
// loop is testable without a browser or a live engine.
import { createInitialState, executeMove } from '../../chess/logic';
import { toFen } from '../../chess/fen';
import type { GameState } from '../../chess/types';
import { detectTerminal, type TerminalOutcome, type TerminalReason } from '../../chess/terminal';
import type { BotGameRecord } from '../types';
import type { BotPlayer, MoveSource, SelfPlayResult } from './types';
import { isLegalMove, parseUciMove, resultFromTerminal } from './rules';

/** Safety cap. Engine-vs-engine games end by mate or a draw rule well before this. */
const MAX_PLIES = 300;

export async function playBotGame(
  white: BotPlayer,
  black: BotPlayer,
  moveSource: MoveSource,
  maxPlies: number = MAX_PLIES,
): Promise<SelfPlayResult> {
  let state: GameState = createInitialState();
  const states: GameState[] = [state];
  const moves: string[] = [];
  let reason: TerminalReason | 'move-cap' | 'engine-error' = 'move-cap';
  let terminal: TerminalOutcome | null = null;

  for (;;) {
    terminal = detectTerminal(states);
    if (terminal) { reason = terminal.reason; break; }
    if (states.length - 1 >= maxPlies) { reason = 'move-cap'; break; }

    const player = state.currentTurn === 'white' ? white : black;
    const uci = await moveSource(toFen(state), player.level);
    if (!uci) { reason = 'engine-error'; break; }
    const move = parseUciMove(uci);
    if (!move || !isLegalMove(state, move)) { reason = 'engine-error'; break; }

    state = executeMove(state, move.from, move.to, move.promo);
    states.push(state);
    moves.push(uci);
  }

  const record: BotGameRecord = {
    moves,
    result: resultFromTerminal(terminal),
    reason,
    whiteSkill: white.level.skill,
    blackSkill: black.level.skill,
    playedAt: new Date().toISOString(),
  };
  return { record, states };
}
