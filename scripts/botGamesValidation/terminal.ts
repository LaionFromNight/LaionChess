// Verifies how a finished game is detected and settled — the heart of "correct
// draw resolution". detectTerminal reads real positions (built by playing moves
// through the app engine, or parsed from a FEN); resultFromTerminal maps each
// terminal to a result, with every draw reason settling to 1/2-1/2.
import { createInitialState, executeMove } from '../../src/chess/logic';
import { parseFen } from '../../src/chess/fen';
import type { GameState } from '../../src/chess/types';
import { detectTerminal } from '../../src/chess/terminal';
import { parseUciMove, resultFromTerminal } from '../../src/tournaments/botGames/rules';
import { assert, assertEq, check } from './harness';
import type { CaseResult } from './types';

/** Plays UCI moves from the initial position, returning every position reached. */
function playAll(uciMoves: string[]): GameState[] {
  let state = createInitialState();
  const states: GameState[] = [state];
  for (const uci of uciMoves) {
    const mv = parseUciMove(uci);
    if (!mv) throw new Error(`unparseable move "${uci}"`);
    state = executeMove(state, mv.from, mv.to, mv.promo);
    states.push(state);
  }
  return states;
}

function fenState(fen: string): GameState {
  const s = parseFen(fen);
  if (!s) throw new Error(`could not parse FEN "${fen}"`);
  return s;
}

const FOOL_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const KNIGHT_SHUFFLE = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'];

export function runTerminalCases(): CaseResult[] {
  return [
    check('terminal', 'checkmate is detected with the mated side as loser', () => {
      // 1.f3 e5 2.g4 Qh4# — black mates, so white is the loser.
      const states = playAll(FOOL_MATE);
      const end = detectTerminal(states);
      assert(end, 'expected a terminal outcome');
      assertEq(end!.reason, 'mate', 'reason');
      assertEq(end!.loser, 'white', 'loser');
    }),
    check('terminal', 'stalemate is detected', () => {
      // Black king h8 has no legal move and is not in check.
      const end = detectTerminal([fenState('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')]);
      assert(end, 'expected a terminal outcome');
      assertEq(end!.reason, 'stalemate', 'reason');
    }),
    check('terminal', 'insufficient material (K vs K) is detected', () => {
      const end = detectTerminal([fenState('k7/8/8/8/8/8/8/K7 w - - 0 1')]);
      assert(end, 'expected a terminal outcome');
      assertEq(end!.reason, 'insufficient', 'reason');
    }),
    check('terminal', 'fifty-move rule is detected at halfmove clock 100', () => {
      const end = detectTerminal([fenState('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 100 60')]);
      assert(end, 'expected a terminal outcome');
      assertEq(end!.reason, 'fifty', 'reason');
    }),
    check('terminal', 'threefold repetition is detected', () => {
      const states = playAll(KNIGHT_SHUFFLE);
      const end = detectTerminal(states);
      assert(end, 'expected a terminal outcome');
      assertEq(end!.reason, 'repetition', 'reason');
    }),
    check('terminal', 'an ongoing position has no terminal', () => {
      assertEq(detectTerminal([fenState('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')]), null, 'ongoing');
    }),

    check('settlement', 'checkmate of white settles 0-1', () => {
      assertEq(resultFromTerminal({ reason: 'mate', loser: 'white' }), '0-1', 'result');
    }),
    check('settlement', 'checkmate of black settles 1-0', () => {
      assertEq(resultFromTerminal({ reason: 'mate', loser: 'black' }), '1-0', 'result');
    }),
    check('settlement', 'stalemate settles as a draw', () => {
      assertEq(resultFromTerminal({ reason: 'stalemate' }), '1/2-1/2', 'result');
    }),
    check('settlement', 'insufficient material settles as a draw', () => {
      assertEq(resultFromTerminal({ reason: 'insufficient' }), '1/2-1/2', 'result');
    }),
    check('settlement', 'repetition settles as a draw', () => {
      assertEq(resultFromTerminal({ reason: 'repetition' }), '1/2-1/2', 'result');
    }),
    check('settlement', 'fifty-move rule settles as a draw', () => {
      assertEq(resultFromTerminal({ reason: 'fifty' }), '1/2-1/2', 'result');
    }),
    check('settlement', 'a non-terminal ending (move cap / engine error) settles as a draw', () => {
      assertEq(resultFromTerminal(null), '1/2-1/2', 'result');
    }),
  ];
}
