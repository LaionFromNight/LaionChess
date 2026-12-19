// M1.3 publish filter: a course whose opening is Levy's signature stays internal
// (vault notes, not published on the site) so the page never claims "his course".
// Pure data + pure predicate — the catalog filters through it; after the owner
// approves the tag list (M1.3 odbiór) adjusting it means editing this file only.
export const INTERNAL_COURSE_IDS: ReadonlySet<string> = new Set([
  'scotch-game',
  'caro-kann',
  'vienna-game',
  'english-opening',
  'trompowsky-attack',
  'scandinavian',
  'dutch-defense',
]);

export function isPublished(courseId: string): boolean {
  return !INTERNAL_COURSE_IDS.has(courseId);
}