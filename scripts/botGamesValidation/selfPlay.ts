// Verifies the self-play loop with a scripted move source (no browser, no live
// engine): a game is played move by move through the app's own engine, every move
// is legality-checked, and the game stops on a terminal state, the move cap, or an
// engine failure — settling the right result each time.
import { playBotGame } from '../../src/tournaments/botGames/selfPlay';
import type { BotLevel, BotPlayer, MoveSource } from '../../src/tournaments/botGames/types';
import { assert, assertEq, checkAsync } from './harness';
import type { CaseResult } from './types';

const FOOL_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const KNIGHT_SHUFFLE = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'];

const WHITE: BotPlayer = { id: 'bot-white', level: { skill: 5, movetime: 100 } };
const BLACK: BotPlayer = { id: 'bot-black', level: { skill: 9, movetime: 100 } };

/** A MoveSource that replays a fixed move list, optionally recording each request. */
function scriptedSource(moves: string[], capture?: Array<{ fen: string; level: BotLevel }>): MoveSource {
  let i = 0;
  return async (fen, level) => {
    capture?.push({ fen, level });
    return moves[i++] ?? null;
  };
}

export async function runSelfPlayCases(): Promise<CaseResult[]> {
  return [
    await checkAsync('self-play', 'a mating game settles 0-1 with every move recorded', async () => {
      const { record, states } = await playBotGame(WHITE, BLACK, scriptedSource(FOOL_MATE));
      assertEq(record.result, '0-1', 'result');
      assertEq(record.reason, 'mate', 'reason');
      assertEq(record.moves.length, FOOL_MATE.length, 'moves played');
      assertEq(record.moves.join(','), FOOL_MATE.join(','), 'move list');
      assertEq(states.length, record.moves.length + 1, 'states include the start position');
      assertEq(record.whiteSkill, WHITE.level.skill, 'white skill provenance');
      assertEq(record.blackSkill, BLACK.level.skill, 'black skill provenance');
    }),
    await checkAsync('self-play', 'a repetition game settles as a draw', async () => {
      const { record } = await playBotGame(WHITE, BLACK, scriptedSource(KNIGHT_SHUFFLE));
      assertEq(record.result, '1/2-1/2', 'result');
      assertEq(record.reason, 'repetition', 'reason');
      assertEq(record.moves.length, KNIGHT_SHUFFLE.length, 'moves played');
    }),
    await checkAsync('self-play', 'an engine failure settles as a draw with reason engine-error', async () => {
      // The source runs out after two moves → the loop sees a null best move.
      const { record } = await playBotGame(WHITE, BLACK, scriptedSource(['f2f3', 'e7e5']));
      assertEq(record.result, '1/2-1/2', 'result');
      assertEq(record.reason, 'engine-error', 'reason');
      assertEq(record.moves.length, 2, 'moves played before the failure');
    }),
    await checkAsync('self-play', 'the move cap stops an endless game as a draw', async () => {
      const { record } = await playBotGame(WHITE, BLACK, scriptedSource(KNIGHT_SHUFFLE), 4);
      assertEq(record.result, '1/2-1/2', 'result');
      assertEq(record.reason, 'move-cap', 'reason');
      assertEq(record.moves.length, 4, 'moves played (the cap)');
    }),
    await checkAsync('self-play', 'each side is asked at its own skill level', async () => {
      const capture: Array<{ fen: string; level: BotLevel }> = [];
      await playBotGame(WHITE, BLACK, scriptedSource(FOOL_MATE, capture));
      // Fool's mate alternates white, black, white, black.
      assertEq(capture.length, 4, 'one request per ply');
      assertEq(capture[0].level.skill, WHITE.level.skill, 'ply 1 (white) uses white level');
      assertEq(capture[1].level.skill, BLACK.level.skill, 'ply 2 (black) uses black level');
      assertEq(capture[2].level.skill, WHITE.level.skill, 'ply 3 (white) uses white level');
      assertEq(capture[3].level.skill, BLACK.level.skill, 'ply 4 (black) uses black level');
      assert(capture[0].fen.split(' ')[1] === 'w', 'first request is from the initial white-to-move position');
    }),
  ];
}
