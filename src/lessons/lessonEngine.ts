// Guided-lesson progression (LC-80): pure logic over the lesson data. Steps
// carry SAN; this module replays them into one frame per step and checks the
// learner's moves. No React, no storage — testable on bare Node via a bundle.

import type { GameState, Position } from '../chess/types';
import { createInitialState, executeMove } from '../chess/logic';
import { parseFen } from '../chess/fen';
import { resolveSan } from '../chess/san';
import type { Lesson } from '../data/lessons';

export interface LessonFrame {
  /** Position before the step's move. */
  state: GameState;
  /** Position after the step's move (equals `state` when the SAN is unresolvable). */
  after: GameState;
  san: string;
  player: boolean;
  hint?: string;
  explain?: string;
  /** Squares the SAN resolves to (null = bad data; the view then skips validation). */
  from: Position | null;
  to: Position | null;
}

/** Replay a lesson's SAN steps into one frame per step. */
export function buildFrames(lesson: Lesson): LessonFrame[] {
  const frames: LessonFrame[] = [];
  let cur: GameState = lesson.startFen
    ? (parseFen(lesson.startFen) ?? createInitialState())
    : createInitialState();
  for (const step of lesson.steps) {
    const r = resolveSan(cur, step.san);
    const before = cur;
    if (r) cur = executeMove(cur, r.from, r.to, r.promotionPiece);
    frames.push({
      state: before, after: cur, san: step.san, player: step.player,
      hint: step.hint, explain: step.explain,
      from: r?.from ?? null, to: r?.to ?? null,
    });
  }
  return frames;
}

/** True when the learner's from/to squares are exactly the step's move. */
export function stepMatches(frame: LessonFrame, from: Position, to: Position): boolean {
  return frame.from !== null && frame.to !== null
    && from.col === frame.from.col && from.row === frame.from.row
    && to.col === frame.to.col && to.row === frame.to.row;
}