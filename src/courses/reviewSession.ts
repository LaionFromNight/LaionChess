// Builds the cross-course review session: the lines that are due now across
// all courses, ordered most-overdue first, preferring distinct courses so one
// session touches as many openings as possible. The session itself is played
// by the existing trainer (Practice mode, one line per mount), so results are
// recorded under the usual per-course SRS ids — no new storage, no migration.

import type { Course } from './useCourses';
import { dueIds, loadSrs, type SrsState } from './srs';

export interface ReviewItem {
  courseId: string;
  courseName: string;
  lineId: string;
  lineName: string;
  /** SRS due timestamp; lower = more overdue. */
  due: number;
}

const DEFAULT_LIMIT = 5;

export function buildReviewSession(
  courses: Record<string, Course>,
  limit: number = DEFAULT_LIMIT,
  now: number = Date.now(),
  loadSrsFor: (courseId: string) => SrsState = loadSrs,
): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (const course of Object.values(courses)) {
    const srs = loadSrsFor(course.id);
    for (const id of dueIds(course, srs, now)) {
      const line = course.lines.find(l => l.id === id);
      if (!line) continue;
      items.push({
        courseId: course.id,
        courseName: course.name,
        lineId: id,
        lineName: line.name,
        due: srs[id].due,
      });
    }
  }
  items.sort((a, b) => a.due - b.due);

  // First pass: the most overdue line of each distinct course.
  const picked: ReviewItem[] = [];
  const usedCourses = new Set<string>();
  for (const item of items) {
    if (usedCourses.has(item.courseId)) continue;
    usedCourses.add(item.courseId);
    picked.push(item);
    if (picked.length >= limit) return picked;
  }
  // Second pass: fill remaining slots with the next most overdue lines.
  for (const item of items) {
    if (picked.includes(item)) continue;
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
}