// Gate for the puzzle pool: the user makes the first and the last move of every
// solution, and every move is legal in the app's own chess engine.
// Developer-facing output (CI log), so messages stay in code, untranslated.
//
// Run: npm test -- puzzles

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFen } from '../src/chess/fen';
import { executeMove } from '../src/chess/logic';
import { resolveSan } from '../src/chess/san';

interface Puzzle { id: string; fen: string; solution: string[]; mateIn: number }

const puzzles = JSON.parse(readFileSync(join(process.cwd(), 'public', 'courses', 'puzzles.json'), 'utf8')) as Puzzle[];

function problemsOf(p: Puzzle): string[] {
  let state = parseFen(p.fen);
  if (!state) return ['the FEN cannot be read'];
  const problems: string[] = [];
  // Lichess stores the opponent's move first; imported as is, the user plays the losing side.
  if (p.solution.length % 2 === 0) problems.push('the last move belongs to the opponent');
  if (p.mateIn !== Math.ceil(p.solution.length / 2)) problems.push(`mateIn is ${p.mateIn}, but the user makes ${Math.ceil(p.solution.length / 2)} moves`);
  for (const san of p.solution) {
    const move = resolveSan(state, san);
    if (!move) return [...problems, `${san} is not possible`];
    state = executeMove(state, move.from, move.to, move.promotionPiece);
    if (san.includes('#') !== Boolean(state.isCheckmate)) problems.push(`${san} ${state.isCheckmate ? 'is mate, but not marked' : 'is not mate'}`);
  }
  return problems;
}

let failed = puzzles.length === 0 ? 1 : 0;
const seen = new Set<string>();
for (const p of puzzles) {
  const problems = problemsOf(p);
  if (seen.has(p.id)) problems.push('duplicate id');
  seen.add(p.id);
  if (problems.length === 0) continue;
  failed++;
  console.log(`FAIL  ${p.id}: ${problems.join('; ')}`);
}
console.log(`\n${puzzles.length} puzzles checked · ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
