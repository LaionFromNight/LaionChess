// Compares every move the courses teach with the engine's best move and lists
// the ones that lose a pawn or more. A report for whoever edits a course, not
// a CI check: named gambits belong on the list, and the numbers vary a little.
// Developer-facing output, so messages stay in code, untranslated.
//
// Run: npm run sweep:courses              all courses, about a minute and a half
//      npm run sweep:courses -- lion      only the courses whose id contains "lion"

import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { startEngine } from './courseSweep/engine';
import { copyEngine } from './courseSweep/engineCopy';
import { taughtMoves, type TaughtMove } from './courseSweep/taughtMoves';

const QUICK_MS = 90;
const DEEP_MS = 1500;
/** A quick look this close to the best move needs no second one. */
const QUICK_MARGIN_CP = 50;
const REPORT_CP = 100;

const moves = taughtMoves(join(process.cwd(), 'public', 'courses'), process.argv[2] ?? '');
const queue = moves.filter((m) => !m.endsGame);
const found: { move: TaughtMove; loss: number; best: string }[] = [];

async function work(enginePath: string): Promise<void> {
  const engine = startEngine(enginePath);
  const loss = async (m: TaughtMove, ms: number) => {
    const before = await engine.judge(m.fenBefore, ms);
    const after = await engine.judge(m.fenAfter, ms);
    return { cp: before.cp + after.cp, best: before.best };
  };
  for (let m = queue.shift(); m; m = queue.shift()) {
    if ((await loss(m, QUICK_MS)).cp < QUICK_MARGIN_CP) continue;
    const { cp, best } = await loss(m, DEEP_MS);
    if (cp >= REPORT_CP) found.push({ move: m, loss: cp, best });
  }
  engine.quit();
}

const workers = Math.max(1, Math.min(6, availableParallelism() - 2));
const engineCopy = copyEngine(join(process.cwd(), 'public', 'engine'));
try {
  await Promise.all(Array.from({ length: workers }, () => work(engineCopy.path)));
} finally {
  engineCopy.remove();
}

for (const { move, loss, best } of found.sort((a, b) => b.loss - a.loss)) {
  console.log(`−${(loss / 100).toFixed(1)}  ${move.course} · ${move.line}: ${move.sans.join(' ')}  (engine: ${best})`);
}
console.log(`\n${moves.length} taught moves, ${found.length} lose a pawn or more`);
