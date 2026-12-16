// Game-review analysis (LC-75): classify played moves by their eval swing and
// summarize the game. Pure — the view feeds evals (centipawns, White's
// perspective, from the analysis engine) and renders the verdicts. Severity
// thresholds come from the existing blunder detector (src/blunder), so review
// marks and the blunder tracker agree on what counts as a blunder.

import type { Position } from '../chess/types';
import { classifyEvalDrop, type BlunderSeverity } from '../blunder';

export interface RawReviewedPly {
  /** 0-based ply index in the game. */
  ply: number;
  san: string;
  /** Side that played this ply. */
  color: 'w' | 'b';
  /** Squares the move was played between (null = unresolvable); last-move highlight (LC-85). */
  from: Position | null;
  to: Position | null;
  /** Eval before the move, centipawns from White's perspective (null = not analysed). */
  evalBefore: number | null;
  /** Eval after the move, same perspective (null = not analysed). */
  evalAfter: number | null;
}

/** Negative severities come from the shared blunder detector; the positive ones
 * (! and !!) are review-local (LC-82) — the blunder tracker never sees them. */
export type ReviewSeverity = BlunderSeverity | 'good' | 'brilliant';

export interface ReviewedPly extends RawReviewedPly {
  /** Eval the mover lost in centipawns (positive = they did worse); null when unanalysed. */
  evalDropCp: number | null;
  /** Severity: negative from the shared blunder thresholds, positive from the
   * review's own gain thresholds; null for neutral moves or missing evals. */
  severity: ReviewSeverity | null;
}

export interface ReviewSummary {
  analysedPlies: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  /** Good moves (!) — LC-82. */
  goodMoves: number;
  /** Brilliant moves (!!) — LC-82. */
  brilliantMoves: number;
  /** 0–100 share of analysed moves without a severity mark. */
  cleanPct: number;
  /** Mean per-move accuracy in % (LC-81); null when nothing was analysed. */
  accuracyPct: number | null;
  /** White's moves accuracy in % (LC-88); null when no White move was analysed. */
  accuracyWhitePct: number | null;
  /** Black's moves accuracy in % (LC-88); null when no Black move was analysed. */
  accuracyBlackPct: number | null;
  /** Ply indices of blunders — the "key moments" to jump to. */
  keyMoments: number[];
}

/** Eval swing caused by the mover: White losing = before−after, Black losing = after−before. */
function swingCp(p: RawReviewedPly): number | null {
  if (p.evalBefore === null || p.evalAfter === null) return null;
  return p.color === 'w' ? p.evalBefore - p.evalAfter : p.evalAfter - p.evalBefore;
}

/**
 * Positive-move thresholds (LC-82), in centipawns of eval gain in the mover's
 * favour: an offline proxy for chess.com's ! / !! marks — gain buckets, not a
 * best-move comparison. Data, same style as BLUNDER_THRESHOLDS.
 */
export const GOOD_MOVE_THRESHOLDS = {
  good: 50,
  brilliant: 150,
} as const;

export function classifyPly(p: RawReviewedPly): ReviewedPly {
  const drop = swingCp(p);
  let severity: ReviewSeverity | null = null;
  if (drop !== null) {
    severity = classifyEvalDrop(drop)
      ?? (drop <= -GOOD_MOVE_THRESHOLDS.brilliant ? 'brilliant'
        : drop <= -GOOD_MOVE_THRESHOLDS.good ? 'good' : null);
  }
  return { ...p, evalDropCp: drop, severity };
}

export function classifyGame(plies: RawReviewedPly[]): ReviewedPly[] {
  return plies.map(classifyPly);
}

/**
 * Per-move accuracy buckets (LC-81): eval drop in centipawns → accuracy %.
 * A simplified offline approximation of the continuous accuracy metric shown
 * on chess.com — buckets, not the win-probability formula. Monotonic: bigger
 * drops never score higher.
 */
export interface AccuracyBucket {
  maxDropCp: number;
  accuracy: number;
}

export const ACCURACY_BUCKETS: AccuracyBucket[] = [
  { maxDropCp: 10, accuracy: 100 },
  { maxDropCp: 30, accuracy: 96 },
  { maxDropCp: 60, accuracy: 90 },
  { maxDropCp: 120, accuracy: 80 },
  { maxDropCp: 250, accuracy: 60 },
  { maxDropCp: 400, accuracy: 40 },
  { maxDropCp: Infinity, accuracy: 20 },
];

/** Accuracy % for one move from its eval drop; a gain (negative drop) scores 100. */
export function moveAccuracy(evalDropCp: number): number {
  const drop = Math.max(0, evalDropCp);
  for (const b of ACCURACY_BUCKETS) {
    if (drop <= b.maxDropCp) return b.accuracy;
  }
  return 20;
}

/** Game accuracy: mean of per-move accuracies; null when nothing was analysed. */
export function gameAccuracy(reviewed: ReviewedPly[]): number | null {
  let sum = 0;
  let n = 0;
  for (const p of reviewed) {
    if (p.evalDropCp === null) continue;
    sum += moveAccuracy(p.evalDropCp);
    n++;
  }
  return n === 0 ? null : Math.round(sum / n);
}

export function summarize(reviewed: ReviewedPly[]): ReviewSummary {
  const analysed = reviewed.filter((p) => p.evalDropCp !== null);
  const counts = { inaccuracy: 0, mistake: 0, blunder: 0 };
  let goodMoves = 0;
  let brilliantMoves = 0;
  const keyMoments: number[] = [];
  for (const p of reviewed) {
    if (!p.severity) continue;
    // Positive marks count separately — a good move stays "clean".
    if (p.severity === 'good') { goodMoves++; continue; }
    if (p.severity === 'brilliant') { brilliantMoves++; continue; }
    counts[p.severity]++;
    if (p.severity === 'blunder') keyMoments.push(p.ply);
  }
  const marked = counts.inaccuracy + counts.mistake + counts.blunder;
  return {
    analysedPlies: analysed.length,
    inaccuracies: counts.inaccuracy,
    mistakes: counts.mistake,
    blunders: counts.blunder,
    goodMoves,
    brilliantMoves,
    cleanPct: analysed.length === 0 ? 0 : Math.round(((analysed.length - marked) / analysed.length) * 100),
    accuracyPct: gameAccuracy(reviewed),
    accuracyWhitePct: gameAccuracy(reviewed.filter((p) => p.color === 'w')),
    accuracyBlackPct: gameAccuracy(reviewed.filter((p) => p.color === 'b')),
    keyMoments,
  };
}