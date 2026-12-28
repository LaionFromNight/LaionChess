// Gate for the master-game library: every game must replay to its last move
// through the app's own chess engine, and every coach note must sit on a move.
// Developer-facing output (CI log), so messages stay in code, untranslated.
//
// Run: npm test -- master-games

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePgn } from '../src/chess/pgn';
import { replayGame } from '../src/review/replayGame';

interface Game { id: string; result: string; pgn: string; notes: Array<{ ply: number }> }
interface Library { players: Array<{ games: Game[] }> }

const library = JSON.parse(readFileSync(join(process.cwd(), 'public', 'games', 'master-games.json'), 'utf8')) as Library;
const games = library.players.flatMap(p => p.games);

/** A cut-off game still replays without an error, so the raw text must run to its result marker. */
function isComplete(g: Game): boolean {
  const movetext = g.pgn.replace(/^\s*(\[[^\n]*\]\s*)+/, '').replace(/\{[^}]*\}/g, '');
  return !/[{}]/.test(movetext) && movetext.trimEnd().endsWith(` ${g.result}`);
}

function problemsOf(g: Game): string[] {
  const parsed = parsePgn(g.pgn).games;
  if (parsed.length !== 1) return [`the PGN holds ${parsed.length} games instead of one`];
  const problems: string[] = [];
  const { plies, error } = replayGame(parsed[0]);
  if (plies.length === 0) problems.push('no moves');
  if (!isComplete(g)) problems.push('the moves do not run to the result marker');
  if (error) problems.push(`half-move ${plies.length + 1} (${parsed[0].moves[plies.length]?.san}) does not fit the position`);
  for (const n of g.notes) {
    if (n.ply < 1 || n.ply > plies.length) problems.push(`note on half-move ${n.ply}, but the game replays ${plies.length}`);
  }
  if (parsed[0].tags.Result !== g.result) problems.push(`result ${g.result}, but the PGN says ${parsed[0].tags.Result}`);
  const plyCount = Number(parsed[0].tags.PlyCount ?? plies.length);
  if (!error && plyCount !== plies.length) problems.push(`the PGN announces ${plyCount} half-moves, but holds ${plies.length}`);
  return problems;
}

let failed = games.length === 0 ? 1 : 0;
// A game between two players of the library is listed under both, with one id.
const seen = new Map<string, string>();
for (const g of games) {
  const problems = problemsOf(g);
  if ((seen.get(g.id) ?? g.pgn) !== g.pgn) problems.push('the same id is used for a different game');
  seen.set(g.id, g.pgn);
  if (problems.length > 0) failed++;
  console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${g.id}`);
  for (const p of problems) console.log(`  ${p}`);
}
console.log(`\n${seen.size} games checked · ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
