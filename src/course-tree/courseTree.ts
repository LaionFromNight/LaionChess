import type { Course, CourseLine } from '../courses/useCourses';
import type { Progress } from '../courses/progress';

// ── course tree (M1.1): chapters/studies derived from a course, unlock state,
// shuffle drill order. Pure logic — the view renders it, App wires it. ────────

export interface CourseChapter {
  id: string;
  tag: string;
  lines: CourseLine[];
}

/** Chapter order: book taxonomy first, folded-export lines last, unknown tags
 *  alphabetical after. Stable so the tree never reshuffles between renders. */
const CHAPTER_TAG_ORDER = ['Main', 'Sideline', 'Trap', 'Punish', 'Line'];

export function buildChapters(course: Course): CourseChapter[] {
  const byTag = new Map<string, CourseLine[]>();
  for (const line of course.lines ?? []) {
    const tag = line.tag || 'Line';
    const bucket = byTag.get(tag) ?? [];
    bucket.push(line);
    byTag.set(tag, bucket);
  }
  const tags = [...byTag.keys()].sort((a, b) => {
    const ia = CHAPTER_TAG_ORDER.indexOf(a);
    const ib = CHAPTER_TAG_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? CHAPTER_TAG_ORDER.length : ia) - (ib === -1 ? CHAPTER_TAG_ORDER.length : ib);
    return a.localeCompare(b);
  });
  return tags.map(tag => ({ id: `chapter-${tag}`, tag, lines: byTag.get(tag)! }));
}

/** Chapters flattened into study order (the unlock sequence). */
export function flattenChapters(chapters: CourseChapter[]): CourseLine[] {
  return chapters.flatMap(c => c.lines);
}

/** Sequential unlock: the first study is open; a study opens when the previous
 *  one is learned. Mirrors the chessly lock ladder without copying its layout. */
export function unlockedStudyIds(course: Course, progress: Progress): Set<string> {
  const flat = flattenChapters(buildChapters(course));
  const open = new Set<string>();
  for (let i = 0; i < flat.length; i++) {
    if (i === 0 || progress.learn[flat[i - 1].id]) open.add(flat[i].id);
  }
  return open;
}

export function chapterLearned(chapter: CourseChapter, progress: Progress): { learned: number; total: number } {
  return { learned: chapter.lines.filter(l => progress.learn[l.id]).length, total: chapter.lines.length };
}

/** Fisher–Yates: the drill shuffle order. Pure, so tests can pin it. */
export function shuffleLineIds(lineIds: string[]): string[] {
  const out = [...lineIds];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}