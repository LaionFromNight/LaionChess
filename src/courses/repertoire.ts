// ── Drill repertoire scope ────────────────────────────────────────────────────
// A course can carry lines tagged `Alternate` — a different repertoire the
// player may never have learned. Drill hides line names while a round runs, so
// drawing an alternate can mark a correct main-repertoire move wrong. The
// player picks a scope before the session; Drill draws, retries and due counts
// for that session all stay inside the pool. Progress and SRS stay untouched.
import type { Course, CourseLine } from './useCourses';
import type { GameState } from '../chess/types';
import { resolvePly, type ResolvedMove } from '../board/topArrows';

export type DrillScope = 'main' | 'all';

export function isAlternateLine(line: Pick<CourseLine, 'tag'>): boolean {
  return line.tag.toLowerCase() === 'alternate';
}

/** True when a line belongs to the Drill pool for the given scope. */
export function inScope(line: Pick<CourseLine, 'tag'>, scope: DrillScope): boolean {
  return scope === 'all' || !isAlternateLine(line);
}

/**
 * Indices of the lines a Drill session may draw from, in course order.
 * A course without alternates (or a degenerate empty pool) falls back to all lines.
 */
export function drillPool(course: Course, scope: DrillScope): number[] {
  const pool = course.lines
    .map((l, i) => (inScope(l, scope) ? i : -1))
    .filter(i => i >= 0);
  return pool.length ? pool : course.lines.map((_, i) => i);
}

/** The pool as line objects, for counters (mastered / due). */
export function drillPoolLines(course: Course, scope: DrillScope): CourseLine[] {
  return drillPool(course, scope).map(i => course.lines[i]);
}

// ── branch options at the live position ──────────────────────────────────────

/** One course line that agrees with every played move so far, offering its
 *  next ply (resolved against the board) as a right answer. */
export interface BranchOption {
  idx: number;
  line: CourseLine;
  move: ResolvedMove;
}

/**
 * Every course line whose played SANs match the live position, with its next
 * ply resolved against the board. At a divergence point (King's Gambit after
 * 2...exf4: 3.Nf3 in four lines, 3.Bc4 in the alternate) there is more than
 * one right answer — blind Drill judges the learner's move against all of
 * them, so a correct repertoire move is never marked wrong for picking
 * another branch. `playedSans[i]` is the SAN of the move played at ply i.
 */
export function branchOptions(
  course: Course, state: GameState, playedSans: Array<string | null>, ply: number,
): BranchOption[] {
  const out: BranchOption[] = [];
  course.lines.forEach((line, idx) => {
    const next = line.plies[ply];
    if (!next) return;
    let matches = true;
    for (let i = 0; i < ply; i++) {
      if (line.plies[i]?.san !== playedSans[i]) { matches = false; break; }
    }
    if (!matches) return;
    const move = resolvePly(state, next);
    if (move) out.push({ idx, line, move });
  });
  return out;
}

// ── persistence: the choice survives reloads, per course ─────────────────────
const scopeKey = (courseId: string) => `laionchess-drill-scope-${courseId}`;

export function loadDrillScope(courseId: string): DrillScope {
  try {
    return localStorage.getItem(scopeKey(courseId)) === 'all' ? 'all' : 'main';
  } catch { return 'main'; }
}

export function saveDrillScope(courseId: string, scope: DrillScope): void {
  try { localStorage.setItem(scopeKey(courseId), scope); } catch { /* ignore */ }
}