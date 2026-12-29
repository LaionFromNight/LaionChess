// Counts all positions reachable in a few moves ("perft") and compares them
// with the published numbers. A mistake in castling, en passant, promotion,
// pins or checks changes a count. (node, tsx)
// Positions and counts: https://www.chessprogramming.org/Perft_Results
// Run: npx tsx scripts/chess-rules-test.ts
import { parseFen, toFen } from '../src/chess/fen';
import { executeMove, getLegalMoves } from '../src/chess/logic';
import type { GameState, PieceType } from '../src/chess/types';

/** Name, position, and the number of positions after 1, 2, 3… moves. */
const POSITIONS: [string, string, number[]][] = [
  ['starting position', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
  ['castling, pins and captures', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039]],
  ['en passant that opens a check', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['promotions on both sides', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['promotion with capture', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486]],
  ['a middlegame', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079]],
];

const PROMOTIONS: PieceType[] = ['queen', 'rook', 'bishop', 'knight'];

function count(state: GameState, depth: number): number {
  let total = 0;
  state.board.forEach((rank, row) => rank.forEach((piece, col) => {
    if (piece?.color !== state.currentTurn) return;
    const from = { row, col };
    const targets = getLegalMoves(state.board, from, state.enPassantTarget, state.whiteCanCastleKingside, state.whiteCanCastleQueenside, state.blackCanCastleKingside, state.blackCanCastleQueenside);
    for (const to of targets) {
      const choices = piece.type === 'pawn' && (to.row === 0 || to.row === 7) ? PROMOTIONS : [undefined];
      for (const choice of choices) total += depth === 1 ? 1 : count(executeMove(state, from, to, choice), depth - 1);
    }
  }));
  return total;
}

let failures = 0;
for (const [name, fen, expected] of POSITIONS) {
  const state = parseFen(fen)!;
  const got = expected.map((_, i) => count(state, i + 1));
  const problems = [
    ...(got.join() === expected.join() ? [] : [`counted ${got.join(', ')}, expected ${expected.join(', ')}`]),
    ...(toFen(state) === fen ? [] : [`the position is written back as ${toFen(state)}`]),
  ];
  console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${name}${problems.length > 0 ? ` — ${problems.join('; ')}` : ''}`);
  if (problems.length > 0) failures++;
}
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
