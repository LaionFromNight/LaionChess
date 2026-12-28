// Move numbers as in a score sheet (node, tsx). Run: npx tsx scripts/move-number-test.ts
import { parsePgn } from '../src/chess/pgn';
import { moveNumberLabel } from '../src/chess/moveNumber';
import { replayGame } from '../src/review/replayGame';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}
const labels = (pgn: string) => {
  const { states, plies } = replayGame(parsePgn(pgn).games[0]);
  return plies.map((p, i) => `${moveNumberLabel(states[i])}${p.san}`).join(' ');
};

check('numbers count moves, not half-moves', labels('1. e4 e5 2. Nf3 Nc6 *') === '1.e4 1…e5 2.Nf3 2…Nc6', labels('1. e4 e5 2. Nf3 Nc6 *'));
const fromFen = labels('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40"]\n\n40... Kd7 41. e4 *');
check('a game that starts with Black keeps its own numbers', fromFen === '40…Kd7 41.e4', fromFen);

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
