// ── Drill repertoire scope ────────────────────────────────────────────────────
// A course can carry lines tagged `Alternate` — a different repertoire the
// player may never have learned. Drill hides line names while a round runs, so
// drawing an alternate can mark a correct main-repertoire move wrong. The
// player picks a scope before the session; Drill draws, retries and due counts
// for that session all stay inside the pool. Progress and SRS stay untouched.
import type { Course, CourseLine } from './useCourses';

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