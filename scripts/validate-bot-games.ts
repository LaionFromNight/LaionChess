// CI/developer gate for the tournament bot games: verifies that bot-vs-bot games
// are played as legal Stockfish-style games within a limited budget, that draws are
// settled correctly, and that a recorded game reproduces its result. Pure logic —
// the engine is injected as a scripted move source, so this runs without a browser.
// Developer-facing output (CI log), so messages stay in code, untranslated.
//
// Run: npm run validate:bot-games

import { validateBotGames } from './botGamesValidation/index';
import type { CaseResult } from './botGamesValidation/types';

function printCase(r: CaseResult): void {
  const line = `${r.status}  [${r.group}] ${r.name}`;
  console.log(r.status === 'FAIL' && r.detail ? `${line}\n        → ${r.detail}` : line);
}

const report = await validateBotGames();

console.log('Bot game validation — legal self-play, draw settlement, reproducible records');
console.log('');
for (const r of report.results) printCase(r);

console.log('');
console.log(`Summary: ${report.passed}/${report.results.length} checks passed · ${report.failed} failed`);

if (report.failed > 0) {
  console.log('Bot game validation FAILED');
  process.exit(1);
}
console.log('Bot game validation PASSED');
