// Finished engine games and the blunder tracker (node, tsx).
// Run: npx tsx scripts/blunder-tracker-test.ts
const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });

import { loadBlunderEvents } from '../src/blunder';
import { parsePgn } from '../src/chess/pgn';
import type { PieceColor } from '../src/chess/types';
import { archiveGame, type Outcome } from '../src/review/archiveGame';
import { isPlayedGame, loadPlayedGames, type PlayedGame } from '../src/review/playedGamesState';
import { recordMistakes } from '../src/review/recordMistakes';
import { replayGame, reviewReplay } from '../src/review/replayGame';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const replayOf = (moves: string) => replayGame(parsePgn(`${moves} *`).games[0]);
let minute = 0;
function play(moves: string, player: PieceColor, outcome: Outcome): PlayedGame {
  archiveGame({ last: replayOf(moves).states.at(-1)!, player, outcome, opponent: 'Stockfish' }, new Date(2026, 11, 29, 12, minute++));
  const game = loadPlayedGames()[0];
  if (!isPlayedGame(game)) throw new Error('the saved game does not say who played');
  return game;
}

const mated = play('1. f3 e5 2. g4 Qh4#', 'white', 'lose');
const saved = parsePgn(mated.pgn).games[0];
check('the mating move is saved', saved.moves.at(-1)?.san === 'Qh4#' && !replayGame(saved).error, saved.moves.map(m => m.san).join(' '));
check('result, date and names are saved', saved.result === '0-1' && saved.tags.White === 'You' && saved.tags.Black === 'Stockfish' && saved.tags.Date === '2026.12.29', JSON.stringify(saved.tags));
const results = (['win', 'lose', 'draw'] as Outcome[]).flatMap(o => (['white', 'black'] as PieceColor[]).map(p => play('1. e4 e5', p, o).result)).join(' ');
check('resignations and lost clocks have a result', results === '1-0 0-1 0-1 1-0 1/2-1/2 1/2-1/2', results);

// White: 1.f3 loses 90 (inaccuracy), 2.g4 allows mate. Black: 1...e5 loses 200.
const review = reviewReplay(replayOf('1. f3 e5 2. g4 Qh4#'), [30, -60, 140, -9900, -9900]);
recordMistakes(review, mated);
recordMistakes(review, mated, { 2: 'e4' });
const events = loadBlunderEvents();
check('only the user\'s own mistakes are tracked, once each', events.map(e => `${e.moveNumber}${e.moveSan} ${e.severity}`).join() === '1.f3 inaccuracy,2.g4 blunder', events.map(e => e.moveSan).join());
check('a better move found later is added and a missed mate is capped', events[1]?.bestMoveSan === 'e4' && events[1]?.evalDropCp === 1000);
recordMistakes(review, mated);
check('a repeated review keeps the better move until a new one is found', loadBlunderEvents()[1]?.bestMoveSan === 'e4');
recordMistakes(reviewReplay(replayOf('1. f3 e5 2. g4 Qh4#'), [null, null, null, null, null]), mated);
check('a review without an engine deletes nothing', loadBlunderEvents().length === 2);
recordMistakes(reviewReplay(replayOf('1. f3 e5 2. g4 Qh4#'), [30, 20, 140, -9900, -9900]), mated);
check('a move that is no longer a mistake goes away', loadBlunderEvents().map(e => e.moveSan).join() === 'g4');
recordMistakes(review, mated);
const second = play('1. f3 e5 2. g4 Qh4#', 'black', 'win');
recordMistakes(review, second);
check('another game is listed first, seen from Black', loadBlunderEvents().map(e => e.moveSan).join() === 'e5,f3,g4' && loadBlunderEvents()[0].player === 'black');

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
