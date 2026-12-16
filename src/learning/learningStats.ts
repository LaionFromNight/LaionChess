// Loads the learning-path numbers from the stats the app already keeps —
// per-course SRS state (laionchess-srs-*), per-theme puzzle stats
// (laionchess-theme-stats) and finished endgames (laionchess-endgames-done).
// Read-only: the training views own their keys; nothing here writes.
import { loadSrs } from '../courses/srs';
import { loadThemeStats } from '../puzzles/themeStatsState';
import { ENDGAMES } from '../data/endgames';
import { MOTIFS } from '../data/tacticMotifs';
import type { Course } from '../courses/useCourses';
import type { LearningStats } from './learningPath';

const ENDGAMES_DONE_KEY = 'laionchess-endgames-done';

function loadEndgamesDone(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(ENDGAMES_DONE_KEY) ?? '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function loadLearningStats(courses: Record<string, Course>): LearningStats {
  let linesLearned = 0;
  let linesTotal = 0;
  for (const c of Object.values(courses)) {
    linesLearned += Object.keys(loadSrs(c.id)).length;
    linesTotal += c.lines.length;
  }
  const themeStats = loadThemeStats();
  const mate = themeStats.mate ?? { solved: 0, attempted: 0 };
  return {
    linesLearned,
    linesTotal,
    tacticThemesTouched: Object.values(themeStats).filter((t) => t.attempted > 0).length,
    tacticThemesTotal: Object.keys(MOTIFS).length,
    mateSolved: mate.solved,
    mateAttempted: mate.attempted,
    endgamesDone: Object.keys(loadEndgamesDone()).length,
    endgamesTotal: ENDGAMES.length,
  };
}