// The moves the courses teach: each position where it is the learner's turn, once.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toFen } from '../../src/chess/fen';
import { createInitialState, executeMove } from '../../src/chess/logic';
import { resolveSan } from '../../src/chess/san';

export interface TaughtMove {
  course: string;
  line: string;
  /** SANs from the start, the taught move last. */
  sans: string[];
  fenBefore: string;
  fenAfter: string;
  endsGame: boolean;
}

interface CourseFile {
  playAs: 'w' | 'b';
  lines: { id: string; plies: { san: string }[] }[];
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/** `filter` keeps only the courses whose id contains it. */
export function taughtMoves(coursesDir: string, filter: string): TaughtMove[] {
  const { courses } = readJson<{ courses: { id: string; file: string }[] }>(join(coursesDir, 'manifest.json'));
  const moves = new Map<string, TaughtMove>();
  for (const { id, file } of courses.filter((c) => c.id.includes(filter))) {
    const course = readJson<CourseFile>(join(coursesDir, file));
    const learner = course.playAs === 'w' ? 'white' : 'black';
    for (const line of course.lines) {
      let state = createInitialState();
      line.plies.forEach(({ san }, ply) => {
        const move = resolveSan(state, san);
        if (!move) throw new Error(`${file} · ${line.id}: ${san} is not legal (run npm run validate:courses)`);
        const next = executeMove(state, move.from, move.to, move.promotionPiece);
        const fenBefore = toFen(state);
        const key = `${fenBefore}|${san}`;
        if (state.currentTurn === learner && !moves.has(key)) {
          moves.set(key, {
            course: id, line: line.id, sans: line.plies.slice(0, ply + 1).map((p) => p.san),
            fenBefore, fenAfter: toFen(next), endsGame: next.isCheckmate || next.isStalemate,
          });
        }
        state = next;
      });
    }
  }
  return [...moves.values()];
}
