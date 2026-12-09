import type { BlunderSeverity } from './types';

export const BLUNDER_THRESHOLDS = {
  inaccuracy: 80,
  mistake: 180,
  blunder: 300,
} as const;

export function classifyEvalDrop(evalDropCp: number): BlunderSeverity | null {
  if (evalDropCp >= BLUNDER_THRESHOLDS.blunder) return 'blunder';
  if (evalDropCp >= BLUNDER_THRESHOLDS.mistake) return 'mistake';
  if (evalDropCp >= BLUNDER_THRESHOLDS.inaccuracy) return 'inaccuracy';
  return null;
}
