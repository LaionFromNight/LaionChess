// Game review logic without an engine (node, tsx). Run: npx tsx scripts/game-review-test.ts
import { parsePgn } from '../src/chess/pgn';
import { evaluateBatch } from '../src/review/engineEvals';
import { replayGame, reviewReplay } from '../src/review/replayGame';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

// Scholar's mate: 3...Nf6 is the losing blunder (ply index 5).
const game = parsePgn('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0').games[0];
const replay = replayGame(game);
const evals = [20, 30, 30, 0, 10, 20, 9900, 9900];

const before = reviewReplay(replay, []);
check('all moves are there before any eval', before.reviewed.length === 7 && before.states.length === 8);
check('no marks and no accuracy before any eval', before.reviewed.every(p => p.severity === null) && before.summary.accuracyPct === null);

const partial = reviewReplay(replay, evals.slice(0, 4));
check('a partial analysis marks only analysed moves', partial.summary.analysedPlies === 3 && partial.reviewed[5].severity === null);

const full = reviewReplay(replay, evals);
check('the blunder is found once its evals are in', full.reviewed[5].severity === 'blunder' && full.summary.keyMoments.join() === '5');

const seen: string[] = [];
const batch = await evaluateBatch(['a', 'b', 'c'], async fen => fen.charCodeAt(0), {
  onProgress: (p, sofar) => { seen.push(`${p.done}/${p.total}:${sofar.filter(e => e !== null).length}`); },
});
check('progress reports the evals known so far', seen.join(' ') === '1/3:1 2/3:2 3/3:3' && batch.evals.join() === '97,98,99', seen.join(' '));

const broken = replayGame(parsePgn('1. e4 e5 2. Ke4 1-0').games[0]);
check('an impossible move is reported', broken.error === 'invalid-move');

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
