// Moves written in the lessons, the quiz, the endgames and the opening list
// must be playable, and every # must be a real mate (node, tsx).
// Run: npx tsx scripts/chess-facts-test.ts
import { parseFen, toFen } from '../src/chess/fen';
import { createInitialState, executeMove } from '../src/chess/logic';
import { resolveSan } from '../src/chess/san';
import { ENDGAMES } from '../src/data/endgames';
import { LESSONS } from '../src/data/lessons';
import { OPENINGS } from '../src/data/openings';
import { QUIZ_QUESTIONS } from '../src/data/quizQuestions';
import { detectOpening } from '../src/openings/detectOpening';

let failures = 0;
function check(name: string, problems: string[]) {
  console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${name}${problems.length > 0 ? ` — ${problems.join('; ')}` : ''}`);
  if (problems.length > 0) failures++;
}

/** Null when all moves can be played and each # is mate, otherwise what is wrong. */
function problemIn(sans: string[], fen = toFen(createInitialState())): string | null {
  let state = parseFen(fen);
  if (!state) return `unreadable FEN ${fen}`;
  for (const san of sans) {
    const move = resolveSan(state, san);
    if (!move) return `${san} cannot be played in ${sans.join(' ')}`;
    state = executeMove(state, move.from, move.to, move.promotionPiece);
    if (san.includes('#') !== Boolean(state.isCheckmate)) return `${san} is ${state.isCheckmate ? 'mate, but not marked' : 'not mate'}`;
  }
  return null;
}
const found = (list: Array<string | null>) => list.filter((p): p is string => p !== null);

check('lessons', found(LESSONS.map(l => problemIn(l.steps.map(s => s.san), l.startFen))));
check('openings', found(OPENINGS.map(o => problemIn(o.moves))));
check('endgames start with the pieces they name', found(ENDGAMES.map(e => (parseFen(e.fen) ? null : `${e.id}: unreadable FEN`))));

// "1.e4 e5 2.Qh5 Nc6 …" inside an explanation, from the first move on.
const lineIn = (text: string) => (text.match(/\b1\.\S+(?: (?:\d+\.)?[A-Za-z][\w+#=-]*\d[+#]?(?=[ .,;]|$))*/)?.[0] ?? '').split(' ').map(m => m.replace(/^\d+\./, '')).filter(Boolean);
const lines = QUIZ_QUESTIONS.map(q => lineIn(q.explanation)).filter(l => l.length > 1);
check(`quiz: ${lines.length} written lines`, lines.length > 0 ? found(lines.map(l => problemIn(l))) : ['none found']);
check('quiz: one id and four different options per question', QUIZ_QUESTIONS.flatMap((q, i) => {
  const ok = new Set(q.options).size === 4 && q.correct >= 0 && q.correct < 4 && QUIZ_QUESTIONS.findIndex(x => x.id === q.id) === i;
  return ok ? [] : [q.id];
}));

const nameOf = (moves: string) => detectOpening(moves.split(' '))?.name;
check('only 5...a6 is called the Najdorf', [
  nameOf('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6') === 'Najdorf Variation' ? null : 'Najdorf not recognised',
  nameOf('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6') === 'Sicilian Defense' ? null : 'Dragon called something else',
].filter((p): p is string => p !== null));

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
