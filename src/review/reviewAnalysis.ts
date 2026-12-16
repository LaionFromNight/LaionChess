// Game-review analysis (LC-75): classify played moves by their eval swing and
// summarize the game. Pure — the view feeds evals (centipawns, White's
// perspective, from the analysis engine) and renders the verdicts. Severity
// thresholds come from the existing blunder detector (src/blunder), so review
// marks and the blunder tracker agree on what counts as a blunder.

import { classifyEvalDrop, type BlunderSeverity } from '../blunder';

export interface RawReviewedPly {
  /** 0-based ply index in the game. */
  ply: number;
  san: string;
  /** Side that played this ply. */
  color: 'w' | 'b';
  /** Eval before the move, centipawns from White's perspective (null = not analysed). */
  evalBefore: number | null;
  /** Eval after the move, same perspective (null = not analysed). */
  evalAfter: number | null;
}

export interface ReviewedPly extends RawReviewedPly {
  /** Eval the mover lost in centipawns (positive = they did worse); null when unanalysed. */
  evalDropCp: number | null;
  /** Severity from the shared blunder thresholds; null for clean moves or missing evals. */
  severity: BlunderSeverity | null;
}

export interface ReviewSummary {
  analysedPlies: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  /** 0–100 share of analysed moves without a severity mark. */
  cleanPct: number;
  /** Ply indices of blunders — the "key moments" to jump to. */
  keyMoments: number[];
}

/** Eval swing caused by the mover: White losing = before−after, Black losing = after−before. */
function swingCp(p: RawReviewedPly): number | null {
  if (p.evalBefore === null || p.evalAfter === null) return null;
  return p.color === 'w' ? p.evalBefore - p.evalAfter : p.evalAfter - p.evalBefore;
}

export function classifyPly(p: RawReviewedPly): ReviewedPly {
  const drop = swingCp(p);
  return { ...p, evalDropCp: drop, severity: drop === null ? null : classifyEvalDrop(drop) };
}

export function classifyGame(plies: RawReviewedPly[]): ReviewedPly[] {
  return plies.map(classifyPly);
}

export function summarize(reviewed: ReviewedPly[]): ReviewSummary {
  const analysed = reviewed.filter((p) => p.evalDropCp !== null);
  const counts = { inaccuracy: 0, mistake: 0, blunder: 0 };
  const keyMoments: number[] = [];
  for (const p of reviewed) {
    if (!p.severity) continue;
    counts[p.severity]++;
    if (p.severity === 'blunder') keyMoments.push(p.ply);
  }
  const marked = counts.inaccuracy + counts.mistake + counts.blunder;
  return {
    analysedPlies: analysed.length,
    inaccuracies: counts.inaccuracy,
    mistakes: counts.mistake,
    blunders: counts.blunder,
    cleanPct: analysed.length === 0 ? 0 : Math.round(((analysed.length - marked) / analysed.length) * 100),
    keyMoments,
  };
}