// M1.3 publish filter: courses on this list stay internal (vault notes, not
// published catalog entries). Reserved for harvested content that is not
// published on the site; owner decision 2026-12-19 — our own courses all
// publish, so the set is empty for now. Adjusting it means editing this file.
export const INTERNAL_COURSE_IDS: ReadonlySet<string> = new Set();

export function isPublished(courseId: string): boolean {
  return !INTERNAL_COURSE_IDS.has(courseId);
}