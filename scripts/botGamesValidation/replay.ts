// Verifies the "reproduce the result" guarantee: a recorded game's move list is
// replayed through the app engine and re-derives the settled result. A correct
// record matches; a wrong result, an illegal move or an unparseable move is caught.
import type { BotGameRecord, MatchResult } from '../../src/tournaments/types';
import { replayBotGame } from '../../src/tournaments/botGames/record';
import { assert, assertEq, check } from './harness';
import type { CaseResult } from './types';

const FOOL_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const KNIGHT_SHUFFLE_4 = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

function record(moves: string[], result: MatchResult, reason: BotGameRecord['reason']): BotGameRecord {
  return { moves, result, reason, whiteSkill: 5, blackSkill: 9, playedAt: '2026-12-15T00:00:00.000Z' };
}

export function runReplayCases(): CaseResult[] {
  return [
    check('replay', 'a mating record replays to the same result', () => {
      const out = replayBotGame(record(FOOL_MATE, '0-1', 'mate'));
      assertEq(out.result, '0-1', 're-derived result');
      assertEq(out.matches, true, 'matches');
      assertEq(out.error, undefined, 'no error');
    }),
    check('replay', 'a repetition record replays to a draw', () => {
      const out = replayBotGame(record(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'], '1/2-1/2', 'repetition'));
      assertEq(out.result, '1/2-1/2', 're-derived result');
      assertEq(out.matches, true, 'matches');
    }),
    check('replay', 'a move-cap record (non-terminal) replays consistently as a draw', () => {
      const out = replayBotGame(record(KNIGHT_SHUFFLE_4, '1/2-1/2', 'move-cap'));
      assertEq(out.result, '1/2-1/2', 're-derived result');
      assertEq(out.matches, true, 'matches');
    }),
    check('replay', 'a wrong recorded result is reported as a mismatch', () => {
      const out = replayBotGame(record(FOOL_MATE, '1-0', 'mate'));
      assertEq(out.result, '0-1', 're-derived result (the true one)');
      assertEq(out.matches, false, 'mismatch detected');
    }),
    check('replay', 'an illegal move in the record is caught', () => {
      const out = replayBotGame(record(['e2e5'], '1/2-1/2', 'engine-error'));
      assertEq(out.matches, false, 'mismatch');
      assert(!!out.error && /illegal/.test(out.error), 'error mentions illegal move');
    }),
    check('replay', 'an unparseable move in the record is caught', () => {
      const out = replayBotGame(record(['xyz'], '1/2-1/2', 'engine-error'));
      assertEq(out.matches, false, 'mismatch');
      assert(!!out.error && /unparseable/.test(out.error), 'error mentions unparseable move');
    }),
  ];
}
