// Which moves ask for a promotion piece, and when a promotion counts as
// reached in the endgame trainer (node, tsx).
// Run: npx tsx scripts/promotion-test.ts
import { parseFen, toFen } from '../src/chess/fen';
import { executeMove } from '../src/chess/logic';
import { resolveSan } from '../src/chess/san';
import { isPromotion, promotionHolds } from '../src/chess/promotion';
import type { GameState, PieceType, Position } from '../src/chess/types';

let failures = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures++;
}

const square = (s: string): Position => ({ col: s.charCodeAt(0) - 97, row: 8 - Number(s[1]) });
function play(fen: string, ...moves: string[]): GameState {
  const pieces: Record<string, PieceType> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
  return moves.reduce(
    (state, m) => executeMove(state, square(m.slice(0, 2)), square(m.slice(2, 4)), pieces[m[4]]),
    parseFen(fen)!,
  );
}

const ready = parseFen('8/4P1k1/8/8/8/8/3p2K1/8 w - - 0 1')!;
check('a white pawn on the last rank asks', isPromotion(ready, square('e7'), square('e8')));
check('a black pawn on the last rank asks', isPromotion(ready, square('d2'), square('d1')));
check('a king on the last rank does not ask', !isPromotion(ready, square('g7'), square('g8')));

const far = '8/4P3/8/8/k7/8/8/4K3 w - - 0 1';
check('a safe queen counts', promotionHolds(play(far, 'e7e8q'), 'white'));
check('a safe rook counts', promotionHolds(play(far, 'e7e8r'), 'white'));
check('a knight does not count', !promotionHolds(play(far, 'e7e8n'), 'white'));
check('it does not count for the other side', !promotionHolds(play(far, 'e7e8q'), 'black'));
check('nothing promoted yet', !promotionHolds(parseFen(far)!, 'white'));

const near = '8/3kP3/8/8/8/8/8/4K3 w - - 0 1';
check('a queen the king can take does not count', !promotionHolds(play(near, 'e7e8q'), 'white'));
check('a taken queen does not count', !promotionHolds(play(near, 'e7e8q', 'd7e8'), 'white'));
check('a queen that was not taken counts', promotionHolds(play(near, 'e7e8q', 'd7c7'), 'white'));
check('a protected queen counts', promotionHolds(play('8/3kPK2/8/8/8/8/8/8 w - - 0 1', 'e7e8q'), 'white'));
check('the king catches the pawn on the promotion square', !promotionHolds(play('7k/8/8/8/8/8/pK6/8 b - - 0 1', 'a2a1q'), 'black'));

const two = '1n5k/P1P5/8/8/8/8/8/K7 w - - 7 9';
for (const [move, san] of [['a7b8n', 'axb8=N'], ['c7b8r', 'cxb8=R+'], ['a7a8q', 'a8=Q'], ['c7c8b', 'c8=B']]) {
  const after = play(two, move);
  const written = after.moveHistory[0].san ?? '';
  const read = resolveSan(parseFen(two)!, written);
  check(`${move} is written ${san}`, written === san);
  check(`${san} is read back`, !!read && toFen(executeMove(parseFen(two)!, read.from, read.to, read.promotionPiece)) === toFen(after));
  check(`${san} resets the 50-move counter`, after.halfmoveClock === 0);
}
const old = resolveSan(parseFen('1n5k/P7/8/8/8/8/8/K7 w - - 7 9')!, 'Nxb8=N');
check('a promotion saved by an older version is read', old?.promotionPiece === 'knight' && old.from.row === 1 && old.from.col === 0);

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
