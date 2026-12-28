// Which course teaches an opening. A course fits when every word of its name
// occurs in the full opening name, so "Sicilian Najdorf" fits "Sicilian
// Defense: Najdorf Variation". The most specific course wins, then the one that
// fits the family: "Lion Defense: Anti-Philidor" belongs to the Lion.

import { familyOf } from './openingCatalog';

export interface CourseName {
  id: string;
  name: string;
  /** The catalog's name for the opening, when the course uses another one. */
  opening?: string;
}

/** Words that say nothing about which opening it is. */
const GENERIC = new Set(['attack', 'defense', 'game', 'opening', 'system']);

function words(name: string): string[] {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]s?\b/g, '').split(/[^a-z0-9]+/).filter(Boolean);
}

export function courseForOpening<C extends CourseName>(openingName: string, courses: C[]): C | null {
  const known = new Set(words(openingName));
  const family = new Set(words(familyOf(openingName)));
  let best: C | null = null;
  let bestScore = 0;
  for (const course of courses) {
    const wanted = words(course.opening ?? course.name);
    if (!wanted.every((w) => known.has(w))) continue;
    const specific = wanted.filter((w) => !GENERIC.has(w)).length;
    const score = 2 * specific + (wanted.every((w) => family.has(w)) ? 1 : 0);
    if (score > bestScore) {
      best = course;
      bestScore = score;
    }
  }
  return best;
}
