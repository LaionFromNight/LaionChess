// Learning path (LC-72): stages of chess training with data-driven progress.
// Pure — normalized stats go in, per-stage percentages and the next recommended
// stage come out. The stage list is data (ids, icons, target views); display
// names live in the locale, never here.
export interface StageDef {
  /** Stable id, also a key into the view's locale-name map. */
  id: string;
  icon: string;
  /** App view (hash route) the stage's button opens. */
  targetView: string;
}

export const STAGES: StageDef[] = [
  { id: 'openings', icon: '♟', targetView: 'openings' },
  { id: 'tactics', icon: '🧩', targetView: 'daily-puzzle' },
  { id: 'mate', icon: '♞', targetView: 'daily-puzzle' },
  { id: 'endgames', icon: '♚', targetView: 'endgames' },
];

/** Normalized numbers every stage is computed from (assembled in learningStats.ts). */
export interface LearningStats {
  /** Course lines with an SRS entry, over all lines of all courses. */
  linesLearned: number;
  linesTotal: number;
  /** Puzzle themes with at least one attempt, over all known themes. */
  tacticThemesTouched: number;
  tacticThemesTotal: number;
  /** Mate-themed puzzles solved / attempted. */
  mateSolved: number;
  mateAttempted: number;
  /** Finished endgames over all endgames. */
  endgamesDone: number;
  endgamesTotal: number;
}

export interface StageResult {
  stage: StageDef;
  percent: number;
  done: number;
  total: number;
}

const pct = (done: number, total: number) => (total <= 0 ? 0 : Math.min(100, Math.round((done / total) * 100)));

/** Per-stage progress, in STAGES order. */
export function stageResults(s: LearningStats): StageResult[] {
  return [
    { stage: STAGES[0], percent: pct(s.linesLearned, s.linesTotal), done: s.linesLearned, total: s.linesTotal },
    { stage: STAGES[1], percent: pct(s.tacticThemesTouched, s.tacticThemesTotal), done: s.tacticThemesTouched, total: s.tacticThemesTotal },
    { stage: STAGES[2], percent: pct(s.mateSolved, s.mateAttempted), done: s.mateSolved, total: s.mateAttempted },
    { stage: STAGES[3], percent: pct(s.endgamesDone, s.endgamesTotal), done: s.endgamesDone, total: s.endgamesTotal },
  ];
}

/** The first stage below 100% — the recommended next step; null when all are done. */
export function nextStage(s: LearningStats): StageDef | null {
  return stageResults(s).find((r) => r.percent < 100)?.stage ?? null;
}